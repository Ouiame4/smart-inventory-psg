"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DeprecatedMlPage() {
  const router = useRouter();
  useEffect(() => { router.replace("/scoring"); }, [router]);
  return <div className="p-8 co-text-muted">Redirection vers le scoring dormance...</div>;
}
