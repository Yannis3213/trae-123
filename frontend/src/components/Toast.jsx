import React from 'react';

export default function Toast({ msg, type = 'info' }) {
  return <div className={`toast ${type}`}>{msg}</div>;
}
