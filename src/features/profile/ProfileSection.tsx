import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { profileSchema, type ProfileFormValues } from '@/features/auth/schemas';
import { useSync } from '@/features/offline/SyncContext';
import { getProfile, listDepartments, updateProfile } from '@/services/profile';

function getInitials(fullName: string | undefined, email: string | null | undefined): string {
  const source = fullName?.trim() || email?.split('@')[0]?.replace(/[._-]+/g, ' ') || 'S';
  const parts = source.split(/\s+/).filter(Boolean);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    : source.slice(0, 2).toUpperCase();
}

export function ProfileSection() {
  const { user, signOut } = useAuth();
  const { isOnline } = useSync();
  const queryClient = useQueryClient();
  const [saveSuccess, setSaveSuccess] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => getProfile(user!.id),
    enabled: Boolean(user?.id),
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: listDepartments,
    enabled: Boolean(user?.id),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      departmentId: '',
    },
  });

  useEffect(() => {
    if (profileQuery.data) {
      reset({
        fullName: profileQuery.data.full_name,
        departmentId: profileQuery.data.department_id ?? '',
      });
    } else if (user && !profileQuery.isLoading) {
      const metaName =
        typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : '';
      reset({
        fullName: metaName,
        departmentId: '',
      });
    }
  }, [profileQuery.data, profileQuery.isLoading, user, reset]);

  const mutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      updateProfile({
        userId: user!.id,
        email: user!.email ?? '',
        fullName: values.fullName,
        departmentId: values.departmentId ? values.departmentId : null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile', user?.id], updated);
      reset({
        fullName: updated.full_name,
        departmentId: updated.department_id ?? '',
      });
      setSaveSuccess(true);
    },
  });

  if (!user) {
    return null;
  }

  const queryError = profileQuery.error ?? departmentsQuery.error;
  const initials = getInitials(
    profileQuery.data?.full_name ||
      (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : undefined),
    user.email,
  );

  return (
    <Card
      role="region"
      aria-labelledby="profile-heading"
      className="p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="profile-heading"
                className="text-base font-semibold tracking-tight text-foreground"
              >
                Student Profile
              </h2>
              {isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null}
            </div>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={() => void signOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>

      {queryError ? (
        <Alert variant="destructive">
          {queryError instanceof Error
            ? queryError.message
            : 'Unable to load profile or department presets.'}
        </Alert>
      ) : null}

      {mutation.error ? (
        <Alert variant="destructive">
          {mutation.error instanceof Error
            ? mutation.error.message
            : 'Failed to save profile changes.'}
        </Alert>
      ) : null}

      {saveSuccess ? <Alert variant="success">Profile saved.</Alert> : null}

      {profileQuery.isLoading ? (
        <div className="space-y-4">
          <span className="sr-only">Loading profile...</span>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit((values) => {
            setSaveSuccess(false);
            mutation.mutate(values);
          })}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-full-name">Full name</Label>
              <Input
                id="profile-full-name"
                type="text"
                placeholder="Your full name"
                aria-invalid={Boolean(errors.fullName)}
                {...register('fullName')}
              />
              {errors.fullName ? (
                <p className="text-xs text-destructive">{errors.fullName.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-department">Department</Label>
              <Select
                id="profile-department"
                disabled={departmentsQuery.isLoading}
                {...register('departmentId')}
              >
                <option value="">Select a department...</option>
                {(departmentsQuery.data ?? []).map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {!isOnline ? (
            <p className="text-xs text-muted-foreground">
              You are offline. Reconnect to save changes.
            </p>
          ) : null}

          <div className="flex justify-end pt-1">
            <Button type="submit" disabled={!isOnline || mutation.isPending || !isDirty}>
              {mutation.isPending ? 'Saving...' : 'Save profile'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
