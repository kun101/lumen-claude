import React from 'react';
import { useToast } from '../context/AppContext.jsx';

export default function Toast() {
  const { toast } = useToast();
  if (!toast) return null;
  return (
    <div className="toast-lp" role="status" data-testid="toast">
      <i className="fa-solid fa-circle-check" aria-hidden="true" /> {toast}
    </div>
  );
}
