/**
 * ============================================
 * ERP-SYSTEM - Punto de Entrada de la Aplicación
 * ============================================
 */

import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { ApiProvider } from '../context/ApiContext';
import { MainNavigator } from './navigation/MainNavigator';

// Bandera de activación de MuniERP IA dentro de YJ Nexo ERP (desactivada por defecto). Solo una compilación
// con YJ_MUNICIPAL_ENABLED=true incluye el módulo; se compara en cada punto para que esbuild/Metro eliminen
// el código municipal del paquete del ERP cuando está desactivada.
const MunicipalAccessProvider = process.env.YJ_MUNICIPAL_ENABLED === 'true'
  ? require('../features/municipal/MunicipalAccess').MunicipalAccessProvider
  : function MunicipalDisabled({ children }) { return children; };

export const linking = {
  prefixes: ['https://erp-dep.pages.dev'],
  config: {
    screens: {
      Login: 'login',
      ForgotPassword: 'forgot-password',
      ResetPassword: 'reset-password',
      Customers: 'Customers',
      CustomerDetail: 'CustomerDetail',
      CustomerForm: 'CustomerForm',
      Suppliers: 'Suppliers',
      SupplierDetail: 'SupplierDetail',
      SupplierForm: 'SupplierForm',
      Products: 'Products',
      ProductDetail: 'ProductDetail',
      ProductForm: 'ProductForm',
      Inventory: 'Inventory',
      InventoryMovementForm: 'InventoryMovementForm',
      WarehouseForm: 'WarehouseForm',
      Users: 'Users',
      UserDetail: 'UserDetail',
      UserForm: 'UserForm',
      Roles: 'Roles',
      Password: 'Password',
      ...(process.env.YJ_MUNICIPAL_ENABLED === 'true' ? { Municipal: 'municipal' } : {}),
    },
  },
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ApiProvider>
          <NavigationContainer linking={linking}>
            <MunicipalAccessProvider>
              <MainNavigator />
            </MunicipalAccessProvider>
          </NavigationContainer>
        </ApiProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
