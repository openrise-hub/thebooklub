export const MAX_PDF_SIZE_MB = 25;
export const MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024;

export const ALLOWED_PDF_MIME_TYPES = ["application/pdf"] as const;
export type AllowedPdfMimeType = (typeof ALLOWED_PDF_MIME_TYPES)[number];

export const ALLOWED_EBOOK_MIME_TYPES = ["application/pdf", "application/epub+zip"] as const;
export type AllowedEbookMimeType = (typeof ALLOWED_EBOOK_MIME_TYPES)[number];

export const PRESIGNED_UPLOAD_EXPIRY_SECONDS = 900;
export const PRESIGNED_READ_EXPIRY_SECONDS = 3600;

export const R2_DEFAULT_REGION = "auto";

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 3.0;
export const ZOOM_STEP = 0.25;
export const DEFAULT_ZOOM = 1.0;
