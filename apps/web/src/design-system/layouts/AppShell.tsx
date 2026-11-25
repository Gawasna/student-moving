import React from 'react';
import { CustomerShell, CustomerShellProps } from './CustomerShell';

export type { NavKey } from './CustomerShell';
export type AppShellProps = CustomerShellProps;

/**
 * @deprecated Use role-specific shells (`CustomerShell`, `StaffFieldShell`, `CoordinatorShell`, `AuthEntryShell`).
 * Preserved as a compatibility alias forwarding to `CustomerShell`.
 */
export const AppShell: React.FC<AppShellProps> = (props) => {
  return <CustomerShell {...props} />;
};
