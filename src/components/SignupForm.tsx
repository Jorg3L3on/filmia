"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { isInvitePath } from "@/lib/invite-path";
import { useRef, useState } from "react";
import { AuthLink, AuthScreen } from "@/components/AuthScreen";
import { Button } from "@/components/Button";
import { AuthDivider, GoogleSignInButton } from "@/components/GoogleSignInButton";
import { PasswordField } from "@/components/PasswordField";
import { messageForSignInError } from "@/lib/auth-errors";
import { cn } from "@/lib/cn";
import { safeNextPath } from "@/lib/google-oauth";
import { onboardingHref } from "@/lib/onboarding/steps";
import {
  PASSWORD_MIN_LENGTH,
  SIGNUP_FIELD_ORDER,
  passwordStrength,
  SIGNUP_EMAIL_UNAVAILABLE,
  suggestEmailFix,
  validateEmail,
  validateName,
  validatePassword,
  validateSignup,
  type SignupField,
  type SignupFieldErrors,
} from "@/lib/signup-validation";
import { fieldClass, focusRing } from "@/lib/ui";

type SignupFormProps = {
  googleEnabled: boolean;
};

type RegisterPayload = {
  error?: string;
  fieldErrors?: SignupFieldErrors;
};

const fieldValidators: Record<SignupField, (value: string) => string | undefined> = {
  name: validateName,
  email: validateEmail,
  password: validatePassword,
};

const STRENGTH_BAR_CLASS = [
  "",
  "bg-[#f4d0c1]",
  "bg-white/70",
  "bg-[#d9ead0]",
  "bg-[#d9ead0]",
] as const;

export const SignupForm = ({ googleEnabled }: SignupFormProps) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("callbackUrl"));
  const loginHref = next === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(next)}`;

  const [formError, setFormError] = useState<string | null>(() =>
    messageForSignInError(searchParams.get("error"), "register"),
  );
  const [fieldErrors, setFieldErrors] = useState<SignupFieldErrors>({});
  const [existingAccount, setExistingAccount] = useState(false);
  const [emailFix, setEmailFix] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const inputRefs = { name: nameRef, email: emailRef, password: passwordRef };

  const setFieldError = (field: SignupField, message: string | undefined) => {
    setFieldErrors((current) => ({ ...current, [field]: message }));
  };

  const handleBlur = (field: SignupField) => (event: React.FocusEvent<HTMLInputElement>) => {
    const value = event.target.value;
    // An untouched, empty optional/blank field isn't an error until submit.
    if (!value && field !== "name") {
      return;
    }
    setFieldError(field, fieldValidators[field](value));
    if (field === "email") {
      setEmailFix(suggestEmailFix(value));
    }
  };

  // Once a field has shown an error, re-check as the person fixes it.
  const handleChange = (field: SignupField) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    if (field === "password") {
      setPassword(value);
    }
    if (field === "email") {
      setEmailFix(null);
      setExistingAccount(false);
    }
    if (fieldErrors[field]) {
      setFieldError(field, fieldValidators[field](value));
    }
  };

  const applyEmailFix = () => {
    if (!emailFix || !emailRef.current) {
      return;
    }
    emailRef.current.value = emailFix;
    setEmailFix(null);
    setFieldError("email", undefined);
    emailRef.current.focus();
  };

  const focusFirstInvalid = (errors: SignupFieldErrors) => {
    const first = SIGNUP_FIELD_ORDER.find((field) => errors[field]);
    if (first) {
      inputRefs[first].current?.focus();
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) {
      return;
    }
    setFormError(null);
    setExistingAccount(false);

    const formData = new FormData(event.currentTarget);
    const clientErrors = validateSignup({
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
    setFieldErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) {
      focusFirstInvalid(clientErrors);
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/auth/register", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => ({}))) as RegisterPayload;

      if (!response.ok) {
        const serverErrors = payload.fieldErrors ?? {};
        setFieldErrors(serverErrors);
        setExistingAccount(serverErrors.email === SIGNUP_EMAIL_UNAVAILABLE);
        if (Object.keys(serverErrors).length > 0) {
          focusFirstInvalid(serverErrors);
        } else {
          setFormError(payload.error ?? "No se pudo crear la cuenta. Reintenta en unos segundos.");
        }
        return;
      }

      // A fresh account opens the Bienvenida; finishing it lands on Inicio. Coming from a list
      // invite, it goes back to the invite first (public, so the gate lets it through).
      router.push(isInvitePath(next) ? next : onboardingHref(next));
      router.refresh();
    } catch {
      setFormError("No pudimos conectar. Revisa tu conexión y reintenta.");
    } finally {
      setIsLoading(false);
    }
  };

  const strength = passwordStrength(password);

  return (
    <AuthScreen
      title="Crea tu cuenta"
      footer={
        <AuthLink href={loginHref} lead="¿Ya tienes cuenta?">
          Entrar
        </AuthLink>
      }
    >
      {formError ? (
        <p
          role="alert"
          className="vidrio-aviso"
        >
          {formError}
        </p>
      ) : null}

      {googleEnabled ? (
        <div className="space-y-6">
          <GoogleSignInButton next={next} />
          <AuthDivider label="o con tu correo" />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-fog">
            Nombre <span className="font-normal">(opcional)</span>
          </span>
          <input
            ref={nameRef}
            type="text"
            name="name"
            autoComplete="name"
            className={cn(fieldClass, "min-h-[50px]")}
            placeholder="Tu nombre"
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? "signup-name-error" : undefined}
            onBlur={handleBlur("name")}
            onChange={handleChange("name")}
          />
          {fieldErrors.name ? (
            <span id="signup-name-error" className="block text-sm text-[#f4d0c1]">
              {fieldErrors.name}
            </span>
          ) : null}
        </label>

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
            className={cn(fieldClass, "min-h-[50px]")}
            placeholder="tu@correo.com"
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={
              fieldErrors.email ? "signup-email-error" : emailFix ? "signup-email-fix" : undefined
            }
            onBlur={handleBlur("email")}
            onChange={handleChange("email")}
          />
          {fieldErrors.email ? (
            <span id="signup-email-error" className="block text-sm text-[#f4d0c1]">
              {fieldErrors.email}
              {existingAccount ? (
                <>
                  {" "}
                  <Link href={loginHref} className={cn("inline-flex min-h-11 items-center font-semibold text-paper underline underline-offset-2", focusRing)}>
                    Entrar
                  </Link>
                </>
              ) : null}
            </span>
          ) : emailFix ? (
            <span id="signup-email-fix" className="block text-sm text-fog">
              ¿Quisiste decir{" "}
              <button
                type="button"
                onClick={applyEmailFix}
                className={cn("min-h-11 font-semibold text-paper underline underline-offset-2", focusRing)}
              >
                {emailFix}
              </button>
              ?
            </span>
          ) : null}
        </label>

        <PasswordField
          name="password"
          label="Contraseña"
          autoComplete="new-password"
          placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
          inputRef={passwordRef}
          error={fieldErrors.password}
          onBlur={handleBlur("password")}
          onChange={handleChange("password")}
        >
          <span className="flex items-center gap-2" aria-live="polite">
            <span className="flex flex-1 gap-1" aria-hidden="true">
              {[1, 2, 3, 4].map((segment) => (
                <span
                  key={segment}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors duration-[var(--duration-hover)]",
                    segment <= strength.level ? STRENGTH_BAR_CLASS[strength.level] : "bg-white/15",
                  )}
                />
              ))}
            </span>
            <span className="w-20 text-right text-sm text-fog">{strength.label}</span>
          </span>
        </PasswordField>

        <Button type="submit" size="lg" pending={isLoading} pendingLabel="Creando…" className="w-full">
          Crear cuenta
        </Button>
      </form>
    </AuthScreen>
  );
};
