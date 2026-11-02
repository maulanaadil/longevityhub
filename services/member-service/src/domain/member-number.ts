import { yymm, type DbOrTx } from "@repo/service-kit";
import { invoices } from "../modules/invoices/schema";
import { passports } from "../modules/passport/schema";
import { profiles } from "../modules/registration/schema";
import { nextNumber } from "./numbering";

/** Proposed format (P1-D06): `LH-{KODEHUB}-{YYMM}-{SEQ5}`, e.g. LH-JKT01-2610-00042. */
export const formatMemberNumber = (
  hubCode: string,
  period: string,
  seq: number,
) => `LH-${hubCode}-${period}-${String(seq).padStart(5, "0")}`;

export const nextMemberNumber = (
  tx: DbOrTx,
  hubCode: string,
  timezone: string,
  at = new Date(),
) =>
  nextNumber(
    tx,
    `LH-${hubCode}-${yymm(at, timezone)}-`,
    profiles,
    profiles.memberNumber,
  );

/** `INV-{KODEHUB}-{YYMM}-{SEQ5}`, e.g. INV-JKT01-2610-00007. */
export const nextInvoiceNumber = (
  tx: DbOrTx,
  hubCode: string,
  timezone: string,
  at = new Date(),
) =>
  nextNumber(
    tx,
    `INV-${hubCode}-${yymm(at, timezone)}-`,
    invoices,
    invoices.invoiceNumber,
  );

/** `PS-{KODEHUB}-{YYMM}-{SEQ5}` for the Paspor Sehat. */
export const nextPassportNumber = (
  tx: DbOrTx,
  hubCode: string,
  timezone: string,
  at = new Date(),
) =>
  nextNumber(
    tx,
    `PS-${hubCode}-${yymm(at, timezone)}-`,
    passports,
    passports.passportNumber,
  );
