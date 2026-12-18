"use client";

import { useState, useRef } from "react";
import imageCompression from "browser-image-compression";
import { createClient } from "@/lib/supabase/client";
import { updateAvatarUrl } from "@/app/(dashboard)/profile/actions";
import Image from "next/image";
import { Check, TriangleAlert, User } from "lucide-react";
import { useTranslation } from "@/components/i18n/LanguageContext";

export function AvatarUpload({ currentAvatar, userId }: { currentAvatar?: string | null, userId: string }) {
  const { t } = useTranslation();
  const [avatar, setAvatar] = useState(currentAvatar || "");
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(null);
    setIsUploading(true);

    try {
      const allowed = ["image/jpeg", "image/png", "image/webp"];
      if (!allowed.includes(file.type)) {
        throw new Error("Only JPG, PNG or WEBP images are allowed.");
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image is too large (max 5MB before compression).");
      }
      // 1. Client-side compression
      const options = {
        maxSizeMB: 0.1, // 100KB
        maxWidthOrHeight: 512,
        useWebWorker: true,
      };
      
      const compressedFile = await imageCompression(file, options);
      
      // 2. Upload to Supabase Storage
      const supabase = createClient();
      const fileExt = compressedFile.type === 'image/png' ? 'png' : compressedFile.type === 'image/webp' ? 'webp' : 'jpg';
      const fileName = `${userId}/avatar.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(fileName, compressedFile, { upsert: true, contentType: compressedFile.type });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      // 3. Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from("avatars")
        .getPublicUrl(fileName);

      // 4. Update profile in database
      const result = await updateAvatarUrl(publicUrl);
      
      if (result?.error) {
        throw new Error(result.error);
      }

      // Remove older avatar files so storage does not pile up.
      const { data: oldFiles } = await supabase.storage.from("avatars").list(userId);
      const stale = (oldFiles ?? []).map((f) => `${userId}/${f.name}`).filter((n) => n !== fileName);
      if (stale.length > 0) await supabase.storage.from("avatars").remove(stale);
      setAvatar(`${publicUrl}?v=${Date.now()}`);
      setSuccess("Avatar updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload avatar");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="flex flex-col gap-4 items-center sm:items-start sm:flex-row">
      <div 
        className="w-24 h-24 rounded-full overflow-hidden border-4 border-[var(--color-border)] flex-shrink-0 flex items-center justify-center bg-[var(--color-muted)] relative"
        style={{ boxShadow: "var(--shadow-neo)" }}
      >
        {avatar ? (
          <Image src={avatar} alt="Avatar" fill className="object-cover" unoptimized />
        ) : (
          <User className="h-10 w-10" strokeWidth={2.5} aria-hidden="true" />
        )}
      </div>
      
      <div className="flex flex-col gap-3 flex-1 w-full text-center sm:text-left">
        <div>
          <p className="text-xs text-[var(--color-muted-foreground)] mt-1">JPG, PNG or WEBP, max 5MB. Compressed to about 100KB before upload.</p>
        </div>
        
        <div className="flex flex-col gap-2">
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            id="avatar-upload"
            disabled={isUploading}
          />
          <label 
            htmlFor="avatar-upload"
            className={`neo-btn ${isUploading ? "opacity-50 cursor-not-allowed" : "cursor-pointer"} self-center sm:self-start inline-block`}
          >
            {isUploading ? t("uploading") : t("uploadNewAvatar")}
          </label>
          {avatar && (
            <button type="button" disabled={isUploading} className="neo-btn self-center sm:self-start" onClick={async () => {
              const supabase = createClient();
              const { data: files } = await supabase.storage.from("avatars").list(userId);
              if (files?.length) await supabase.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
              await updateAvatarUrl("");
              setAvatar("");
              setSuccess("Avatar removed.");
            }}>{t("removePhoto")}</button>
          )}
        </div>

        {error && (
          <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--color-destructive)] sm:justify-start">
            <TriangleAlert className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {error}
          </p>
        )}
        {success && (
          <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-[#16a34a] sm:justify-start">
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {success}
          </p>
        )}
      </div>
    </div>
  );
}
