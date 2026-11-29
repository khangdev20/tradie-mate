export const webAppUrl = process.env.NEXT_PUBLIC_WEB_URL
  ?? (process.env.NODE_ENV === "development" ? "http://localhost:3001" : "https://tradiemate.com.au");
