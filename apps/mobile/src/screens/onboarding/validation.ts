import { ApiError } from "@/lib/api";
import { ageFrom } from "@/lib/format";
import type { OnboardingDraft } from "@/stores/onboarding";

export type StepKey = "name" | "birthDate" | "sex" | "hub" | "phone" | "password";
export type Field = "fullName" | "birthDate" | "sex" | "hubId" | "phone" | "email" | "password";
export type FieldErrors = Partial<Record<Field, string>>;

export const PROFILE_STEPS: StepKey[] = ["name", "birthDate", "sex", "hub"];
export const SIGN_UP_STEPS: StepKey[] = [...PROFILE_STEPS, "phone", "password"];

export const FIELD_STEP: Record<Field, StepKey> = {
  fullName: "name",
  birthDate: "birthDate",
  sex: "sex",
  hubId: "hub",
  phone: "phone",
  email: "phone",
  password: "password",
};

const PHONE = /^(\+62|62|0)8\d{7,12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizePhone = (value: string) => value.replace(/[\s-]/g, "");

export const isStepFilled = (step: StepKey, d: OnboardingDraft) => {
  switch (step) {
    case "name":
      return d.fullName.trim().length > 0;
    case "birthDate":
      return d.birthDate.length > 0;
    case "sex":
      return d.sex !== null;
    case "hub":
      return d.hubId !== null;
    case "phone":
      return normalizePhone(d.phone).length > 0;
    case "password":
      return d.password.length > 0;
  }
};

export const validateStep = (step: StepKey, d: OnboardingDraft): FieldErrors => {
  switch (step) {
    case "name": {
      const name = d.fullName.trim();
      if (name.length < 2) return { fullName: "Nama minimal 2 huruf." };
      if (name.length > 150) return { fullName: "Nama maksimal 150 karakter." };
      return {};
    }
    case "birthDate": {
      if (!d.birthDate) return { birthDate: "Pilih tanggal lahir di kalender." };
      const age = ageFrom(d.birthDate);
      if (age < 18) return { birthDate: "Member ILCH minimal berusia 18 tahun." };
      if (age > 110) return { birthDate: "Periksa kembali tahun lahir Anda." };
      return {};
    }
    case "sex":
      return d.sex ? {} : { sex: "Pilih jenis kelamin." };
    case "hub":
      return d.hubId ? {} : { hubId: "Pilih Hub." };
    case "phone": {
      const errors: FieldErrors = {};
      if (!PHONE.test(normalizePhone(d.phone))) errors.phone = "Masukkan nomor HP Indonesia, contoh 0812 3456 7890.";
      if (d.email.trim() && !EMAIL.test(d.email.trim())) errors.email = "Format email tidak valid.";
      return errors;
    }
    case "password": {
      if (d.password.length < 10) return { password: "Kata sandi minimal 10 karakter." };
      if (d.password.length > 128) return { password: "Kata sandi maksimal 128 karakter." };
      const digits = normalizePhone(d.phone).replace(/^\+?62/, "0");
      if (digits.length >= 8 && d.password.includes(digits)) return { password: "Kata sandi tidak boleh memuat nomor HP Anda." };
      return {};
    }
  }
};

const CODE_FIELD: Partial<Record<string, Field>> = {
  PHONE_ALREADY_REGISTERED: "phone",
  INVALID_PHONE: "phone",
  EMAIL_ALREADY_REGISTERED: "email",
  WEAK_PASSWORD: "password",
  HUB_NOT_FOUND: "hubId",
};

const isField = (value: string): value is Field => value in FIELD_STEP;

/** Maps an API error onto the onboarding fields it concerns; empty when it is not field-specific. */
export const fieldErrorsFrom = (error: unknown): FieldErrors => {
  if (!(error instanceof ApiError)) return {};
  const byCode = CODE_FIELD[error.code];
  if (byCode) {
    const suffix = error.code === "PHONE_ALREADY_REGISTERED" ? " Silakan masuk dengan nomor ini." : "";
    return { [byCode]: `${error.message.replace(/\.$/, "")}.${suffix}` };
  }
  const errors: FieldErrors = {};
  for (const e of error.fieldErrors) {
    const name = e.path.split(".").pop() ?? "";
    if (isField(name) && !errors[name]) errors[name] = e.message;
  }
  return errors;
};
