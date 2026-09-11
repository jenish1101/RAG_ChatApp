import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface RadialAction {
  key: string;
  label: string;
  icon: ReactNode;
  onClick: (anchor: HTMLElement) => void;
  disabled?: boolean;
  active?: boolean;
}

interface RadialActionMenuProps {
  /** Viewport-space center point the actions fan out from (the trigger button's center). */
  center: { x: number; y: number };
  /** Fan upward when there's room above the trigger, otherwise downward. */
  openUpward: boolean;
  actions: RadialAction[];
  onClose: () => void;
}

const RADIUS = 46;

/** Evenly spaced angles (degrees, 0 = right, 90 = up) sweeping a 150° dome above/below the trigger. */
function anglesFor(count: number): number[] {
  const span = 150;
  const start = 90 - span / 2;
  if (count === 1) return [90];
  const step = span / (count - 1);
  return Array.from({ length: count }, (_, i) => start + step * i);
}

export default function RadialActionMenu({ center, openUpward, actions, onClose }: RadialActionMenuProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setOpen(true));
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const angles = anglesFor(actions.length);

  return createPortal(
    <>
      <div className="radial-menu-overlay" onClick={onClose} />
      {actions.map((action, i) => {
        const rad = (angles[i] * Math.PI) / 180;
        const tx = Math.round(Math.cos(rad) * RADIUS);
        const tySign = openUpward ? -1 : 1;
        const ty = Math.round(Math.sin(rad) * RADIUS) * tySign;
        return (
          <button
            key={action.key}
            type="button"
            className={`radial-btn ${open ? "open" : ""} ${action.active ? "active" : ""}`}
            style={{
              left: center.x,
              top: center.y,
              // @ts-expect-error custom properties for the fan-out transform
              "--tx": `${tx}px`,
              "--ty": `${ty}px`,
              transitionDelay: `${i * 35}ms`,
            }}
            disabled={action.disabled}
            aria-label={action.label}
            title={action.label}
            onClick={(e) => {
              action.onClick(e.currentTarget);
              onClose();
            }}
          >
            {action.icon}
          </button>
        );
      })}
    </>,
    document.body
  );
}
