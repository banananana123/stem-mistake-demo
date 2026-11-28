"use client";

import React, { useState } from "react";
import { Lock, X, Loader2 } from "lucide-react";
import { api } from "@/lib/api";

interface PinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerified: (pin: string) => void;
  actionDescription?: string;
}

export function PinModal({
  isOpen,
  onClose,
  onVerified,
  actionDescription = "此操作需調用 AI 模型或寫入資料，請輸入管理員 PIN 碼以在展示模式中解鎖：",
}: PinModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;

    setLoading(true);
    setError("");
    try {
      const res = await api.verifyPin(pin.trim());
      if (res.authorized) {
        onVerified(pin.trim());
        setPin("");
        onClose();
      } else {
        setError(res.message || "PIN 碼錯誤");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "驗證失敗");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
            <Lock className="h-4 w-4 text-zinc-700" />
            <span>管理員 PIN 碼驗證</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-600">{actionDescription}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="輸入 Admin PIN (預設 2026)"
            autoFocus
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm tracking-widest text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading || !pin.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              解鎖權限
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
