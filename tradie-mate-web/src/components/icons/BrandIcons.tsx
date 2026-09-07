/**
 * Brand logos used on app-store download buttons.
 * Apple: official black glyph (brand colour). Google Play: official
 * four-colour triangle, paths vendored verbatim from the Google Play badge.
 */

type BrandIconProps = {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
};

export function AppleLogo({ size = 18, className, style }: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size * (315 / 256)}
      viewBox="0 0 256 315"
      fill="#000000"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M213.803 167.03c.442 47.58 41.74 63.413 42.197 63.615c-.35 1.116-6.599 22.563-21.757 44.716c-13.104 19.153-26.705 38.235-48.13 38.63c-21.05.388-27.82-12.483-51.888-12.483c-24.061 0-31.582 12.088-51.51 12.871c-20.68.783-36.428-20.71-49.64-39.793c-27-39.033-47.633-110.3-19.928-158.406c13.763-23.89 38.36-39.017 65.056-39.405c20.307-.387 39.475 13.662 51.889 13.662c12.406 0 35.699-16.895 60.186-14.414c10.25.427 39.026 4.14 57.503 31.186c-1.49.923-34.335 20.044-33.978 59.822M174.24 50.199c10.98-13.29 18.369-31.79 16.353-50.199c-15.826.636-34.962 10.546-46.314 23.828c-10.173 11.763-19.082 30.589-16.678 48.633c17.64 1.365 35.66-8.964 46.64-22.262" />
    </svg>
  );
}

export function GooglePlayLogo({ size = 18, className, style }: BrandIconProps) {
  return (
    <svg
      width={size * (86 / 100)}
      height={size}
      viewBox="0 0 86 100"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path
        fill="#ea4335"
        d="M42.714 48.203L.38 92.557a11.483 11.483 0 0 0 16.814 6.815l47.635-27.13z"
      />
      <path
        fill="#fbbc04"
        d="m85.523 40.663l-20.6-11.798l-23.187 20.348l23.281 22.965L85.46 60.506a11.199 11.199 0 0 0 0-19.843z"
      />
      <path
        fill="#4285f4"
        d="M.379 8.391A11 11 0 0 0 0 11.294v78.361c.003.98.13 1.955.379 2.902L44.165 49.34z"
      />
      <path
        fill="#34a853"
        d="m43.03 50.474l21.893-21.609L17.35 1.61A11.74 11.74 0 0 0 11.45 0A11.48 11.48 0 0 0 .38 8.36z"
      />
    </svg>
  );
}
