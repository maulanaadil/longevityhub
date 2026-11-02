import { asc, eq, inArray } from "drizzle-orm";
import { finalPrice, PackageInput, type PackageView } from "@repo/contracts";
import {
  AppError,
  withTransaction,
  type ActionContext,
  type DbOrTx,
} from "@repo/service-kit";
import type { z } from "zod";
import { invoices } from "../invoices/schema";
import { packagePrices, packages } from "./schema";
import { recordAudit, type MemberDeps } from "../../shared/data";

type PackageData = z.output<typeof PackageInput>;
type PackageRow = typeof packages.$inferSelect;
type PriceRow = typeof packagePrices.$inferSelect;

const PERIOD_ORDER = { BULANAN: 0, TAHUNAN: 1 } as const;

const toView = (p: PackageRow, prices: PriceRow[]): PackageView => ({
  packageId: p.id,
  code: p.code,
  name: p.name,
  description: p.description,
  duration: p.duration,
  schedule: p.schedule,
  benefits: p.benefits,
  included: p.included,
  excluded: p.excluded,
  active: p.active,
  sortOrder: p.sortOrder,
  prices: prices
    .filter((x) => x.packageId === p.id)
    .sort((a, b) => PERIOD_ORDER[a.period] - PERIOD_ORDER[b.period])
    .map((x) => ({
      period: x.period,
      price: x.price,
      discountPercent: x.discountPercent,
      finalPrice: finalPrice(x.price, x.discountPercent),
    })),
  updatedAt: p.updatedAt.toISOString(),
});

const loadViews = async (db: DbOrTx, rows: PackageRow[]) => {
  if (!rows.length) return [];
  const prices = await db
    .select()
    .from(packagePrices)
    .where(
      inArray(
        packagePrices.packageId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => toView(r, prices));
};

const getRow = async (db: DbOrTx, packageId: string) => {
  const [row] = await db
    .select()
    .from(packages)
    .where(eq(packages.id, packageId));
  if (!row) throw new AppError("PACKAGE_NOT_FOUND");
  return row;
};

export const listPackages = async (
  deps: MemberDeps,
  opts: { includeInactive: boolean },
) => {
  const rows = await deps.db
    .select()
    .from(packages)
    .where(opts.includeInactive ? undefined : eq(packages.active, true))
    .orderBy(asc(packages.sortOrder), asc(packages.name));
  return { items: await loadViews(deps.db, rows) };
};

export const getPackage = async (
  deps: MemberDeps,
  packageId: string,
  opts: { includeInactive: boolean },
) => {
  const row = await getRow(deps.db, packageId);
  if (!row.active && !opts.includeInactive)
    throw new AppError("PACKAGE_NOT_FOUND");
  const [view] = await loadViews(deps.db, [row]);
  return view!;
};

const assertCodeFree = async (db: DbOrTx, code: string, exceptId?: string) => {
  const [taken] = await db
    .select({ id: packages.id })
    .from(packages)
    .where(eq(packages.code, code));
  if (taken && taken.id !== exceptId) throw new AppError("PACKAGE_CODE_TAKEN");
};

const writePrices = async (
  db: DbOrTx,
  packageId: string,
  data: PackageData,
) => {
  await db.delete(packagePrices).where(eq(packagePrices.packageId, packageId));
  await db
    .insert(packagePrices)
    .values(data.prices.map((p) => ({ packageId, ...p })));
};

const columns = ({ prices: _, ...rest }: PackageData) => rest;

export const createPackage = async (
  deps: MemberDeps,
  ctx: ActionContext,
  data: PackageData,
) =>
  withTransaction(deps.db, async (tx) => {
    await assertCodeFree(tx, data.code);
    const [row] = await tx.insert(packages).values(columns(data)).returning();
    await writePrices(tx, row!.id, data);
    await recordAudit(tx, ctx, {
      action: "package.created",
      entity: "paket",
      entityId: row!.id,
      after: data,
    });
    const [view] = await loadViews(tx, [row!]);
    return view!;
  });

export const updatePackage = async (
  deps: MemberDeps,
  ctx: ActionContext,
  packageId: string,
  data: PackageData,
) =>
  withTransaction(deps.db, async (tx) => {
    const before = await getRow(tx, packageId);
    await assertCodeFree(tx, data.code, packageId);
    const [row] = await tx
      .update(packages)
      .set(columns(data))
      .where(eq(packages.id, packageId))
      .returning();
    await writePrices(tx, packageId, data);
    await recordAudit(tx, ctx, {
      action: "package.updated",
      entity: "paket",
      entityId: packageId,
      before: (await loadViews(tx, [before]))[0],
      after: data,
    });
    const [view] = await loadViews(tx, [row!]);
    return view!;
  });

export const deletePackage = async (
  deps: MemberDeps,
  ctx: ActionContext,
  packageId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const row = await getRow(tx, packageId);
    const [used] = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(eq(invoices.packageId, packageId))
      .limit(1);
    if (used)
      throw new AppError("CONFLICT", {
        detail: "Paket sudah dipakai pada tagihan; nonaktifkan saja.",
      });
    await tx.delete(packages).where(eq(packages.id, packageId));
    await recordAudit(tx, ctx, {
      action: "package.deleted",
      entity: "paket",
      entityId: packageId,
      before: { code: row.code, name: row.name },
    });
  });
