"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { updateMyProfile, type PublicUser } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// Campos existentes en el modelo (User: name/email/phone) — sin DNI,
// apellidos separados ni fecha de nacimiento del mockup (no existen en la
// tabla `user`, ver decisión previa de alcance).
export function MiPerfilTab({
  accessToken,
  user,
  onUserUpdated,
}: {
  accessToken: string;
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
}) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const isDirty = name !== user.name || phone !== (user.phone ?? "");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDirty) return;
    setFormError(null);
    setSaved(false);
    setIsSaving(true);
    try {
      const updated = await updateMyProfile(accessToken, { name, phone });
      onUserUpdated(updated);
      setName(updated.name);
      setPhone(updated.phone ?? "");
      setSaved(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar tu perfil.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card className="liquid-glass border border-border/80 bg-card/45">
      <CardHeader>
        <CardTitle>Mi perfil</CardTitle>
        <CardDescription>El correo no se puede cambiar.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-name">Nombre completo</Label>
            <Input
              id="profile-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-email">Correo electrónico</Label>
            <Input id="profile-email" type="email" value={user.email} disabled />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-phone">Celular</Label>
            <Input
              id="profile-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="tabular-nums"
            />
            <span className="text-xs text-muted-foreground">
              Lo usará el repartidor para contactarte en la entrega.
            </span>
          </div>

          {formError && (
            <Alert variant="destructive">
              <AlertDescription data-testid="profile-form-error">{formError}</AlertDescription>
            </Alert>
          )}

          {saved && !formError && (
            <Alert data-testid="profile-form-success">
              <AlertDescription>Tu perfil se actualizó correctamente.</AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            data-testid="profile-submit"
            disabled={!isDirty || isSaving}
            className="liquid-pill w-fit rounded-full"
          >
            {isSaving ? "Guardando..." : "Guardar cambios"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
