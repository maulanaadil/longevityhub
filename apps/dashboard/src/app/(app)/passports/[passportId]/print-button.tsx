"use client";

import { Button } from "@repo/ui/web";

export function PrintButton() {
  return <Button onClick={() => window.print()}>Cetak / Simpan PDF</Button>;
}
