import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { IncidentsPage } from '@/features/incidents/IncidentsPage';
import { MakeupPage } from '@/features/makeup/MakeupPage';
import { OvertimePage } from '@/features/overtime/OvertimePage';
import { SettingsPage } from '@/features/settings/SettingsPage';

const ForecastPage = lazy(() =>
  import('@/features/forecast/ForecastPage').then((m) => ({ default: m.ForecastPage })),
);

function ForecastLoadingFallback() {
  return (
    <div className="space-y-6" aria-label="Loading forecast">
      <span className="sr-only">Loading forecast...</span>
      <div className="space-y-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="p-5 space-y-2.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-36" />
          </Card>
        ))}
      </div>
      <Card className="p-6 space-y-4">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-56 w-full" />
      </Card>
    </div>
  );
}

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
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/overtime" element={<OvertimePage />} />
          <Route path="/makeup" element={<MakeupPage />} />
          <Route
            path="/forecast"
            element={
              <Suspense fallback={<ForecastLoadingFallback />}>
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
