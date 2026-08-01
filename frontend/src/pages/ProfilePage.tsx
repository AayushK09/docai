import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/hooks/useToast";
import { formatDateTime } from "@/lib/utils";

const profileSchema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters"),
});

const passwordSchema = z
  .object({
    current_password: z.string().min(1, "Required"),
    new_password: z
      .string()
      .min(8, "At least 8 characters")
      .regex(/[A-Z]/, "Must contain uppercase")
      .regex(/[0-9]/, "Must contain a number"),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Passwords don't match",
    path: ["confirm_password"],
  });

type ProfileForm = z.infer<typeof profileSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;

export default function ProfilePage() {
  const { user, setAuth, accessToken, refreshToken } = useAuthStore();
  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const {
    register: regProfile,
    handleSubmit: handleProfile,
    formState: { errors: profileErrors },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user?.full_name ?? "" },
  });

  const {
    register: regPassword,
    handleSubmit: handlePassword,
    reset: resetPassword,
    formState: { errors: passwordErrors },
  } = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) });

  const onUpdateProfile = async (values: ProfileForm) => {
    setProfileLoading(true);
    try {
      const updated = await authService.updateProfile({ full_name: values.full_name });
      setAuth(updated, accessToken!, refreshToken!);
      toast({ title: "Profile updated" });
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to update profile" });
    } finally {
      setProfileLoading(false);
    }
  };

  const onChangePassword = async (values: PasswordForm) => {
    setPasswordLoading(true);
    try {
      await authService.updateProfile({
        current_password: values.current_password,
        new_password: values.new_password,
      });
      toast({ title: "Password changed" });
      resetPassword();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Failed to change password";
      toast({ variant: "destructive", title: "Error", description: msg });
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-muted-foreground mt-1">Manage your account details.</p>
      </div>

      {/* Account info */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary">
              {user?.full_name?.charAt(0).toUpperCase() ?? <User />}
            </div>
            <div>
              <CardTitle>{user?.full_name ?? "—"}</CardTitle>
              <CardDescription>{user?.email}</CardDescription>
              <p className="text-xs text-muted-foreground mt-1">
                Member since {user?.created_at ? formatDateTime(user.created_at) : "—"}
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfile(onUpdateProfile)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="full_name">Full Name</Label>
              <Input id="full_name" {...regProfile("full_name")} />
              {profileErrors.full_name && (
                <p className="text-xs text-destructive">{profileErrors.full_name.message}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
              <p className="text-xs text-muted-foreground">Email cannot be changed.</p>
            </div>
            <Button type="submit" disabled={profileLoading}>
              {profileLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Change password */}
      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
          <CardDescription>Choose a strong password with at least 8 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePassword(onChangePassword)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="current_password">Current Password</Label>
              <Input id="current_password" type="password" {...regPassword("current_password")} />
              {passwordErrors.current_password && (
                <p className="text-xs text-destructive">{passwordErrors.current_password.message}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="new_password">New Password</Label>
              <Input id="new_password" type="password" {...regPassword("new_password")} />
              {passwordErrors.new_password && (
                <p className="text-xs text-destructive">{passwordErrors.new_password.message}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirm_password">Confirm New Password</Label>
              <Input id="confirm_password" type="password" {...regPassword("confirm_password")} />
              {passwordErrors.confirm_password && (
                <p className="text-xs text-destructive">{passwordErrors.confirm_password.message}</p>
              )}
            </div>
            <Button type="submit" disabled={passwordLoading}>
              {passwordLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Change password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
