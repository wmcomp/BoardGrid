import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import { DemoRouter } from './route';

const rootEl = document.getElementById('root');
if (rootEl) {
  const root = ReactDOM.createRoot(rootEl);
  root.render(
    <React.StrictMode>
      <DemoRouter />
    </React.StrictMode>,
  );
}
