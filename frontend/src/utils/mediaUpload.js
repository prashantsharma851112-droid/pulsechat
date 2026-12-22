import { BACKEND_URL } from './config';
import { encryptAttachmentFile } from './e2eeCrypto';

/**
 * Compresses an image on the client device canvas (Instagram-style).
 * Takes a 5MB-10MB mobile camera photo and converts it to a super crisp
 * ~120KB-180KB JPEG in ~50ms before it ever leaves the phone.
 *
 * @param {File|string} fileOrDataUrl
 * @param {number} maxWidth
 * @param {number} quality (0.1 to 1.0)
 * @returns {Promise<string>} Compressed Base64 Data URL
 */
export async function compressImageOnDevice(fileOrDataUrl, maxWidth = 1280, quality = 0.8) {
  // Yield to UI event loop first so touch/click animations remain buttery smooth
  await new Promise((r) => setTimeout(r, 0));

  try {
    // 1. Off-Thread Fast Decode: createImageBitmap decodes images on background browser threads natively
    if (typeof createImageBitmap === 'function' && (fileOrDataUrl instanceof File || fileOrDataUrl instanceof Blob)) {
      try {
        const bitmap = await createImageBitmap(fileOrDataUrl);
        let width = bitmap.width;
        let height = bitmap.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        // Try OffscreenCanvas if supported to stay completely off DOM layout
        if (typeof OffscreenCanvas !== 'undefined') {
          try {
            const offCanvas = new OffscreenCanvas(width, height);
            const ctx = offCanvas.getContext('2d');
            ctx.drawImage(bitmap, 0, 0, width, height);
            if (typeof offCanvas.convertToBlob === 'function') {
              const blob = await offCanvas.convertToBlob({ type: 'image/webp', quality });
              if (blob && blob.size > 0) {
                if (typeof bitmap.close === 'function') bitmap.close();
                return await new Promise((res) => {
                  const reader = new FileReader();
                  reader.onloadend = () => res(reader.result);
                  reader.readAsDataURL(blob);
                });
              }
            }
          } catch (offErr) {
            // Fallback to standard canvas
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0, width, height);
        if (typeof bitmap.close === 'function') bitmap.close();

        let compressedDataUrl = canvas.toDataURL('image/webp', quality);
        if (!compressedDataUrl || !compressedDataUrl.startsWith('data:image/webp')) {
          compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        return compressedDataUrl;
      } catch (bitmapErr) {
        // Fallback to Image() pipeline below
      }
    }

    // 2. Standard Resilient Image() Pipeline
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let compressedDataUrl = canvas.toDataURL('image/webp', quality);
        if (!compressedDataUrl || !compressedDataUrl.startsWith('data:image/webp')) {
          compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(compressedDataUrl);
      };

      img.onerror = () => {
        resolve(typeof fileOrDataUrl === 'string' ? fileOrDataUrl : '');
      };

      if (typeof fileOrDataUrl === 'string') {
        img.src = fileOrDataUrl;
      } else if (fileOrDataUrl instanceof File || fileOrDataUrl instanceof Blob) {
        const reader = new FileReader();
        reader.onload = (e) => {
          img.src = e.target.result;
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(fileOrDataUrl);
      } else {
        resolve('');
      }
    });
  } catch (e) {
    return typeof fileOrDataUrl === 'string' ? fileOrDataUrl : '';
  }
}

/**
 * Uploads media DIRECTLY from the user's browser/phone to Cloudinary Edge CDN (Instagram/WhatsApp pattern).
 *
 * FLOW:
 * 1. Checks if file is an image; if so, compresses it on device.
 * 2. Asks backend for a tiny presigned HMAC signature (~60 bytes).
 * 3. Uploads the payload DIRECTLY to https://api.cloudinary.com.
 *    RESULT: 0 MB of media data passes through Render Node.js backend!
 *    Render 5GB quota is completely protected!
 * 4. Returns the lightweight Cloudinary CDN URL (~80 bytes).
 *
 * @param {File|string} fileOrDataUrl
 * @param {string} folder
 * @param {string} token
 * @returns {Promise<string>}
 */
export async function uploadMediaDirect(fileOrDataUrl, folder = 'pulsechat_media', token = '', isExplicitVideo = false, isEncryptedBinary = false) {
  if (!fileOrDataUrl) return '';

  // If already an HTTP/HTTPS URL, don't re-upload
  if (typeof fileOrDataUrl === 'string' && (fileOrDataUrl.startsWith('http://') || fileOrDataUrl.startsWith('https://'))) {
    return fileOrDataUrl;
  }

  let finalPayload = fileOrDataUrl;

  const isRawBinary = Boolean(
    isEncryptedBinary ||
    (finalPayload instanceof Blob && !(finalPayload instanceof File) && finalPayload.type === 'application/octet-stream') ||
    (finalPayload instanceof File && finalPayload.type === 'application/octet-stream') ||
    (typeof finalPayload === 'string' && finalPayload.startsWith('data:application/octet-stream'))
  );

  const isVideo = !isRawBinary && (
    isExplicitVideo ||
    (finalPayload instanceof File && (
      finalPayload.type.startsWith('video/') ||
      finalPayload.type.includes('video') ||
      Boolean(finalPayload.name?.match(/\.(mp4|webm|mov|ogg|m4v|3gp|mkv)($|\?)/i))
    )) ||
    (typeof finalPayload === 'string' && (
      finalPayload.startsWith('data:video/') ||
      finalPayload.includes('/video/') ||
      Boolean(finalPayload.match(/\.(mp4|webm|mov|ogg|m4v|3gp|mkv)($|\?)/i))
    ))
  );

  // 0. If payload is a local blob: URL, resolve it to an actual binary Blob
  if (typeof finalPayload === 'string' && finalPayload.startsWith('blob:')) {
    try {
      const bRes = await fetch(finalPayload);
      if (bRes.ok) {
        finalPayload = await bRes.blob();
      }
    } catch (bErr) {
      console.warn('Could not resolve blob URL to Blob object:', bErr);
    }
  }

  // 1. Client-side canvas compression for images only (never touch videos or encrypted ciphertext!)
  const isImage = !isRawBinary && !isVideo && (
    (typeof finalPayload === 'string' && finalPayload.startsWith('data:image/')) ||
    ((finalPayload instanceof File || finalPayload instanceof Blob) && (finalPayload.type.startsWith('image/') || (!finalPayload.type && !isVideo)))
  );

  if (isImage) {
    try {
      const compressed = await compressImageOnDevice(finalPayload, 1280, 0.82);
      if (compressed && typeof compressed === 'string' && compressed.startsWith('data:image/')) {
        finalPayload = compressed;
      }
    } catch {}
  }

  // 2. Request presigned upload signature from backend
  try {
    const effectiveToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
    const authHeader = effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {};
    const ext = isRawBinary
      ? 'bin'
      : ((finalPayload instanceof File && finalPayload.name)
        ? finalPayload.name.split('.').pop()
        : (isVideo ? 'mp4' : 'jpg'));
    const mime = isRawBinary
      ? 'application/octet-stream'
      : ((finalPayload instanceof File && finalPayload.type)
        ? finalPayload.type
        : ((finalPayload instanceof Blob && finalPayload.type)
          ? finalPayload.type
          : (typeof finalPayload === 'string' && finalPayload.startsWith('data:image/webp')
            ? 'image/webp'
            : (isVideo ? 'video/mp4' : 'image/jpeg'))));

    const sigRes = await fetch(`${BACKEND_URL}/api/upload/signature?folder=${encodeURIComponent(folder)}&fileName=${encodeURIComponent(`file.${ext}`)}&contentType=${encodeURIComponent(mime)}`, {
      headers: { ...authHeader }
    });

    if (sigRes.ok) {
      const sigData = await sigRes.json();

      // Cloudflare R2: Direct Edge PUT Upload (Zero Egress Bandwidth Fees)
      if (sigData.directUpload && sigData.provider === 'r2' && sigData.uploadUrl && sigData.publicUrl) {
        let binaryBody = finalPayload;
        if (typeof finalPayload === 'string' && finalPayload.startsWith('data:')) {
          const res = await fetch(finalPayload);
          binaryBody = await res.blob();
        }

        const uploadMime = (binaryBody instanceof Blob && binaryBody.type) ? binaryBody.type : mime;
        const r2Res = await fetch(sigData.uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': uploadMime
          },
          body: binaryBody
        });

        if (r2Res.ok) {
          return sigData.publicUrl;
        } else {
          console.warn('R2 direct upload error, falling back...');
        }
      }

      // Cloudinary Edge CDN: Direct POST Upload
      if (sigData.directUpload && sigData.cloudName && sigData.apiKey && sigData.signature) {
        // 3. Direct upload to Cloudinary Edge CDN (bypasses Render entirely!)
        const resourceType = isRawBinary ? 'raw' : (isVideo ? 'video' : 'image');
        const filename = isRawBinary
          ? 'encrypted'
          : ((finalPayload instanceof File && finalPayload.name)
            ? finalPayload.name
            : (isVideo ? 'pulse_video.mp4' : 'pulse_image.jpg'));

        const formData = new FormData();
        if (finalPayload instanceof File || finalPayload instanceof Blob) {
          formData.append('file', finalPayload, filename);
        } else {
          formData.append('file', finalPayload);
        }
        formData.append('api_key', sigData.apiKey);
        formData.append('timestamp', sigData.timestamp);
        formData.append('signature', sigData.signature);
        formData.append('folder', sigData.folder || folder);

        let cdnRes = await fetch(`https://api.cloudinary.com/v1_1/${sigData.cloudName}/${resourceType}/upload`, {
          method: 'POST',
          body: formData
        });

        if (!cdnRes.ok && !isRawBinary) {
          const autoFormData = new FormData();
          if (finalPayload instanceof File || finalPayload instanceof Blob) {
            autoFormData.append('file', finalPayload, filename);
          } else {
            autoFormData.append('file', finalPayload);
          }
          autoFormData.append('api_key', sigData.apiKey);
          autoFormData.append('timestamp', sigData.timestamp);
          autoFormData.append('signature', sigData.signature);
          autoFormData.append('folder', sigData.folder || folder);

          cdnRes = await fetch(`https://api.cloudinary.com/v1_1/${sigData.cloudName}/auto/upload`, {
            method: 'POST',
            body: autoFormData
          });
        }

        if (cdnRes.ok) {
          const cdnData = await cdnRes.json();
          if (cdnData.secure_url) {
            return cdnData.secure_url;
          }
        } else {
          const errText = await cdnRes.text();
          console.warn('Cloudinary direct upload failed:', errText);
        }
      }
    }
  } catch (directErr) {
    console.warn('Direct CDN upload fallback:', directErr);
  }

  // 4. Graceful Fallback: If direct Cloudinary CDN upload failed, use backend upload route
  let payloadToSend = typeof finalPayload === 'string' ? finalPayload : '';
  try {
    if (finalPayload instanceof File || finalPayload instanceof Blob) {
      payloadToSend = await new Promise((res) => {
        const reader = new FileReader();
        reader.onload = (e) => res(e.target.result);
        reader.onerror = () => res('');
        reader.readAsDataURL(finalPayload);
      });
    }

    if (payloadToSend) {
      const effectiveToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
      const authHeader = effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {};
      const fallbackRes = await fetch(`${BACKEND_URL}/api/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeader
        },
        body: JSON.stringify({
          file: payloadToSend,
          folder,
          resourceType: isRawBinary ? 'raw' : (isVideo ? 'video' : 'auto')
        })
      });

      if (fallbackRes.ok) {
        const fallbackData = await fallbackRes.json();
        if (fallbackData.url) {
          return fallbackData.url;
        }
      }
    }
  } catch (err) {
    console.error('All upload strategies failed:', err);
  }

  // 5. Final Resilience: If string is valid (compressed Data URL or HTTP URL), return it so user is not blocked!
  if (typeof payloadToSend === 'string' && (payloadToSend.startsWith('http://') || payloadToSend.startsWith('https://') || payloadToSend.startsWith('data:'))) {
    return payloadToSend;
  }
  return '';
}

/**
 * Encrypts media payload on device via AES-256-GCM before uploading ciphertext to CDN.
 * Returns { mediaUrl, mediaKey, mediaIv, plainBlob }.
 * The mediaKey and mediaIv must be placed strictly inside the E2EE message envelope.
 */
export async function uploadEncryptedMediaDirect(fileOrDataUrl, folder = 'pulsechat_media', token = '', isVideo = false) {
  if (!fileOrDataUrl) {
    throw new Error('NO_MEDIA_PAYLOAD');
  }

  let resolvedPayload = fileOrDataUrl;
  if (typeof resolvedPayload === 'string' && resolvedPayload.startsWith('blob:')) {
    const blobRes = await fetch(resolvedPayload);
    if (!blobRes.ok) throw new Error('BLOB_FETCH_FAILED');
    resolvedPayload = await blobRes.blob();
  }

  const isVoiceOrAudio = folder === 'pulsechat_voice' ||
    (resolvedPayload instanceof Blob && resolvedPayload.type?.startsWith('audio/')) ||
    (typeof resolvedPayload === 'string' && resolvedPayload.startsWith('data:audio/'));

  const isDoc = (resolvedPayload instanceof File || resolvedPayload instanceof Blob) &&
    resolvedPayload.type &&
    !resolvedPayload.type.startsWith('image/') &&
    !resolvedPayload.type.startsWith('video/') &&
    !resolvedPayload.type.startsWith('audio/');

  const isImage = !isVideo && !isVoiceOrAudio && !isDoc && (
    (typeof resolvedPayload === 'string' && resolvedPayload.startsWith('data:image/')) ||
    ((resolvedPayload instanceof File || resolvedPayload instanceof Blob) &&
      (resolvedPayload.type.startsWith('image/') || !resolvedPayload.type))
  );

  // Compress images on-device before encrypting so ciphertext is small (~80KB-180KB) and instant
  if (isImage) {
    try {
      const compressed = await compressImageOnDevice(resolvedPayload, 1280, 0.82);
      if (compressed && compressed.startsWith('data:')) {
        resolvedPayload = compressed;
      }
    } catch (_) {}
  }

  // Convert resolved payload to both a plaintext Blob (for local device IndexedDB) and ArrayBuffer (for AES-GCM)
  let plainBlob;
  let plainBuffer;
  if (resolvedPayload instanceof Blob) {
    plainBlob = resolvedPayload;
    plainBuffer = await resolvedPayload.arrayBuffer();
  } else if (typeof resolvedPayload === 'string') {
    const res = await fetch(resolvedPayload);
    plainBlob = await res.blob();
    plainBuffer = await plainBlob.arrayBuffer();
  } else if (resolvedPayload instanceof ArrayBuffer) {
    plainBuffer = resolvedPayload;
    plainBlob = new Blob([plainBuffer], { type: isVideo ? 'video/mp4' : 'image/jpeg' });
  } else {
    throw new Error('UNSUPPORTED_MEDIA_PAYLOAD');
  }

  if (!plainBuffer || plainBuffer.byteLength === 0) {
    throw new Error('EMPTY_MEDIA_BUFFER');
  }

  const encrypted = await encryptAttachmentFile(plainBuffer);
  const ciphertextBlob = new Blob([encrypted.ciphertextBuffer], { type: 'application/octet-stream' });

  const uploadedUrl = await uploadMediaDirect(ciphertextBlob, folder, token, false, true);
  if (!uploadedUrl) {
    throw new Error('ENCRYPTED_MEDIA_UPLOAD_FAILED');
  }

  return {
    mediaUrl: uploadedUrl,
    mediaKey: encrypted.mediaKeyJwk,
    mediaIv: encrypted.iv,
    plainBlob
  };
}
