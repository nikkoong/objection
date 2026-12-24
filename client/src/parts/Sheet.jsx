import { useEffect, useRef } from 'react';

export default function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
    >
      <div className="sheet-body">
        <header>
          <h2>{title}</h2>
          <button className="quiet" onClick={() => ref.current.close()}>Close</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
