import React from 'react';
import { createRoot } from 'react-dom/client';
import MunicipalStandaloneApp from './app/MunicipalStandaloneApp';
// Entrada web de la variante MuniERP IA (F0). La variante YJ Nexo usa src/web.jsx.
createRoot(document.getElementById('root')).render(<MunicipalStandaloneApp />);
