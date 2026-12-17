import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { IncidentsPage } from '@/features/incidents/IncidentsPage';
import { MakeupPage } from '@/features/makeup/MakeupPage';
import { OvertimePage } from '@/features/overtime/OvertimePage';
import { SettingsPage } from '@/features/settings/SettingsPage';

const ForecastPage = lazy(() =>
  import('@/features/forecast/ForecastPage').then((m) => ({ default: m.ForecastPage })),
);

export function AppRoutes() {
  return (
    <Routes>
      {/* Public authentication routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Authenticated application routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/overtime" element={<OvertimePage />} />
          <Route path="/makeup" element={<MakeupPage />} />
          <Route
            path="/forecast"
            element={
              <Suspense
                fallback={
                  <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground">
                    Loading forecast...
                  </div>
                }
              >
                <ForecastPage />
              </Suspense>
            }
          />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
