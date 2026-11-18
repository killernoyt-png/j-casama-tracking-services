import type { Metadata } from 'next';
import AdminLoginForm from '@/components/AdminLoginForm';

export const metadata: Metadata = {
  title: 'Administrator sign in | J. Casama Tracking Services',
};

export default function LoginPage() {
  return <AdminLoginForm nextPath="/dashboard" />;
}
