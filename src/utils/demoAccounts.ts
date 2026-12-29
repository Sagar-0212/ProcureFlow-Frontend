import { BackendRole } from '../types/backend';

export interface DemoAccount {
  role: BackendRole;
  label: string;
  hint: string;
  email: string;
}

/**
 * Public demo sign-ins. The password is meant to be seen: these accounts exist only in the private
 * in-memory database the backend creates for each demo visitor, never in the real one.
 */
export const DEMO_PASSWORD = 'Demo@12345';

const DEMO_DOMAIN = '@demo.procureflow.example';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'ADMIN', label: 'Admin', hint: 'Full access to every module', email: `admin${DEMO_DOMAIN}` },
  { role: 'EMPLOYEE', label: 'Employee', hint: 'Raise purchase requests', email: `employee${DEMO_DOMAIN}` },
  { role: 'MANAGER', label: 'Manager', hint: 'Approve or reject requests', email: `manager${DEMO_DOMAIN}` },
  { role: 'PROCUREMENT_OFFICER', label: 'Procurement', hint: 'Quotes, orders and deliveries', email: `procurement${DEMO_DOMAIN}` },
  { role: 'FINANCE_OFFICER', label: 'Finance Officer', hint: 'Invoice matching and payments', email: `finance${DEMO_DOMAIN}` },
];

export const isDemoEmail = (email?: string | null): boolean =>
  !!email && email.trim().toLowerCase().endsWith(DEMO_DOMAIN);
