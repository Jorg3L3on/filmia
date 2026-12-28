"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { AuthLink, AuthScreen } from "@/components/AuthScreen";
import { Button } from "@/components/Button";
import { AuthDivider, GoogleSignInButton } from "@/components/GoogleSignInButton";
import { PasswordField } from "@/components/PasswordField";
import { messageForSignInError } from "@/lib/auth-errors";
import { cn } from "@/lib/cn";
import { safeNextPath } from "@/lib/google-oauth";
import { onboardingHref } from "@/lib/onboarding/steps";
import { validateEmail } from "@/lib/signup-validation";
import { fieldClass } from "@/lib/ui";

type LoginFormProps = {
  googleEnabled: boolean;
};

export const LoginForm = ({ googleEnabled }: LoginFormProps) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = safeNextPath(searchParams.get("callbackUrl"));
  const [error, setError] = useState<string | null>(() =>
    messageForSignInError(searchParams.get("error")),
  );
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const signupHref =
    callbackUrl === "/" ? "/registro" : `/registro?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) {
      return;
    }
    setError(null);

    const formData = new FormData(event.currentTarget);
    // Same words as /registro, but only «empty» for the password: its length is a sign-up rule.
    const errors = {
      email: validateEmail(String(formData.get("email") ?? "")),
      password: formData.get("password") ? undefined : "Escribe tu contraseña.",
    };
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      (errors.email ? emailRef : passwordRef).current?.focus();
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; onboarding?: boolean };

      if (!response.ok) {
        setError(payload.error ?? "No se pudo iniciar sesión. Reintenta en unos segundos.");
        return;
      }

      // An account that never finished the Bienvenida picks up where it left off.
      router.push(payload.onboarding ? onboardingHref(callbackUrl) : callbackUrl);
      router.refresh();
    } catch {
      setError("No pudimos conectar. Revisa tu conexión y reintenta.");
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = (field: "email" | "password") => () =>
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));

  return (
    <AuthScreen
      title="Entrar a Filmia"
      footer={
        <AuthLink href={signupHref} lead="¿Aún no tienes cuenta?">
          Crear cuenta
        </AuthLink>
      }
    >
      {error ? (
        <p
          role="alert"
          className="vidrio-aviso"
        >
          {error}
        </p>
      ) : null}

      {googleEnabled ? (
        <div className="space-y-6">
          <GoogleSignInButton next={callbackUrl} />
          <AuthDivider label="o con tu correo" />
        </div>
      ) : null}

      <form method="post" action="/api/auth/login" onSubmit={handleSubmit} noValidate className="space-y-6">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-fog">Correo</span>
          <input
            ref={emailRef}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            className={cn(fieldClass, "min-h-[50px]")}
            placeholder="tu@correo.com"
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            onChange={clearError("email")}
          />
          {fieldErrors.email ? (
            <span id="login-email-error" role="alert" className="block text-sm text-[#f4d0c1]">
              {fieldErrors.email}
            </span>
          ) : null}
        </label>

        <PasswordField
          name="password"
          label="Contraseña"
          autoComplete="current-password"
          inputRef={passwordRef}
          error={fieldErrors.password}
          onChange={clearError("password")}
        />

        <Button type="submit" size="lg" pending={isLoading} pendingLabel="Entrando…" className="w-full">
          Entrar
        </Button>
      </form>
    </AuthScreen>
  );
};
