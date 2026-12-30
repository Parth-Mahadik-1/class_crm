export const APP_BRAND = {
  name: import.meta.env.VITE_INSTITUTE_NAME?.trim() || "ClassDesk",
  tagline:
    import.meta.env.VITE_APP_TAGLINE?.trim() || "Coaching Institute Management",
} as const;
