import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, ZoomIn, ZoomOut, RotateCw, RefreshCw, Crop } from 'lucide-react';
import { useBackHandler } from '../../utils/backNavigation';

/**
 * Interactive 1:1 Square DP Cropper Modal
 * Guarantees every user & group DP is saved in a uniform 1:1 ratio (480x480 JPEG).
 */
export default function DpCropModal({
  file,
  isOpen,
  onCancel,
  onConfirm,
  outputSize = 480,
  shape = 'circle', // 'circle' | 'rounded'
  title = 'Crop Display Picture (1:1)'
}) {
  useBackHandler(() => onCancel?.(), Boolean(isOpen && file));

  const [imgUrl, setImgUrl] = useState('');
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0); // 0 | 90 | 180 | 270
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isExporting, setIsExporting] = useState(false);

  const imgElRef = useRef(null);
  const dragStateRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const frameSize = typeof window !== 'undefined'
    ? Math.min(300, Math.max(220, Math.round(window.innerWidth * 0.74)))
    : 280;

  useEffect(() => {
    if (!isOpen || !file) {
      setImgUrl('');
      setNaturalSize({ width: 0, height: 0 });
      return;
    }

    let objectUrl = '';
    if (typeof file === 'string') {
      setImgUrl(file);
    } else {
      objectUrl = URL.createObjectURL(file);
      setImgUrl(objectUrl);
    }

    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });

    return () => {
      if (objectUrl) {
        try { URL.revokeObjectURL(objectUrl); } catch (_) {}
      }
    };
  }, [isOpen, file]);

  const isQuarterTurn = rotation % 180 !== 0;
  const rotW = isQuarterTurn ? naturalSize.height : naturalSize.width;
  const rotH = isQuarterTurn ? naturalSize.width : naturalSize.height;
  const baseScale = (rotW > 0 && rotH > 0)
    ? Math.max(frameSize / rotW, frameSize / rotH)
    : 1;
  const totalScale = baseScale * zoom;
  const maxPanX = rotW > 0 ? Math.max(0, (rotW * totalScale - frameSize) / 2) : 0;
  const maxPanY = rotH > 0 ? Math.max(0, (rotH * totalScale - frameSize) / 2) : 0;

  const clampOffset = useCallback((x, y, mX = maxPanX, mY = maxPanY) => ({
    x: Math.max(-mX, Math.min(mX, x)),
    y: Math.max(-mY, Math.min(mY, y))
  }), [maxPanX, maxPanY]);

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y));
  }, [zoom, rotation, maxPanX, maxPanY, clampOffset]);

  const handlePointerDown = (e) => {
    if (!naturalSize.width) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) {}
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y
    };
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setOffset(clampOffset(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy));
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handleApplyCrop = async () => {
    const img = imgElRef.current;
    if (!img || !naturalSize.width || isExporting) return;

    setIsExporting(true);
    try {
      const out = outputSize;
      const outScale = out / frameSize;
      const canvas = document.createElement('canvas');
      canvas.width = out;
      canvas.height = out;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, out, out);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.save();
      ctx.translate(out / 2 + offset.x * outScale, out / 2 + offset.y * outScale);
      ctx.scale(totalScale * outScale, totalScale * outScale);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -naturalSize.width / 2, -naturalSize.height / 2, naturalSize.width, naturalSize.height);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      onConfirm?.(dataUrl);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || !file || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={() => onCancel?.()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100050,
        background: 'rgba(6, 8, 14, 0.94)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        userSelect: 'none'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '390px',
          background: '#11131d',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: '24px',
          padding: '16px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.75)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
          color: '#ffffff'
        }}
      >
        {/* Header */}
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Crop size={18} color="#38bdf8" />
            <div>
              <div style={{ fontSize: '0.96rem', fontWeight: 800 }}>{title}</div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Drag & zoom so every DP stays exact 1:1 size</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel Crop"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* 1:1 Interactive Square Crop Frame */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            position: 'relative',
            width: `${frameSize}px`,
            height: `${frameSize}px`,
            borderRadius: '18px',
            overflow: 'hidden',
            background: '#05070c',
            border: '2px solid rgba(56, 189, 248, 0.5)',
            touchAction: 'none',
            cursor: naturalSize.width ? 'grab' : 'wait'
          }}
        >
          {imgUrl && (
            <img
              ref={imgElRef}
              src={imgUrl}
              alt="Crop Preview"
              draggable={false}
              onLoad={(e) => {
                setNaturalSize({
                  width: e.currentTarget.naturalWidth || e.currentTarget.width || 480,
                  height: e.currentTarget.naturalHeight || e.currentTarget.height || 480
                });
              }}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: naturalSize.width ? `${naturalSize.width}px` : 'auto',
                height: naturalSize.height ? `${naturalSize.height}px` : 'auto',
                maxWidth: 'none',
                maxHeight: 'none',
                transform: `translate(-50%, -50%) translate3d(${offset.x}px, ${offset.y}px, 0) scale(${totalScale}) rotate(${rotation}deg)`,
                transformOrigin: 'center center',
                willChange: 'transform',
                pointerEvents: 'none'
              }}
            />
          )}

          {/* Visual Circle / Rounded DP Guide Mask */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: shape === 'circle' ? '50%' : '26%',
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.48)',
                border: '1.5px solid rgba(255, 255, 255, 0.72)'
              }}
            />
          </div>
        </div>

        {/* Zoom + Rotate + Reset Controls */}
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ZoomOut size={16} color="#94a3b8" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.02}
            value={zoom}
            aria-label="Crop Zoom"
            onChange={(e) => setZoom(Number(e.target.value))}
            style={{ flex: 1, accentColor: '#38bdf8', cursor: 'pointer' }}
          />
          <ZoomIn size={16} color="#38bdf8" />
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            title="Rotate 90°"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.07)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <RotateCw size={15} />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset Crop"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.07)',
              color: '#94a3b8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} />
          </button>
        </div>

        {/* Footer Actions */}
        <div style={{ width: '100%', display: 'flex', gap: '10px', paddingTop: '2px' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '14px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              color: '#cbd5e1',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={!naturalSize.width || isExporting}
            style={{
              flex: 1.4,
              padding: '10px',
              borderRadius: '14px',
              border: 'none',
              background: 'linear-gradient(135deg, #38bdf8, #6366f1)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '0.86rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: !naturalSize.width || isExporting ? 'not-allowed' : 'pointer',
              boxShadow: '0 6px 18px rgba(56, 189, 248, 0.35)'
            }}
          >
            <Check size={16} />
            <span>{isExporting ? 'Applying...' : 'Apply 1:1 DP'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
