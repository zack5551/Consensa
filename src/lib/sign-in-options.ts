/**
 * Which ways to sign in are switched on. Email is always on. Phone (a code by text) and Google are off until zack
 * turns each one on in Vercel, after its checks pass (AWS approval and LEX/PIA for phone; LEX/PIA and the Google
 * consent screen for Google). Both are public values because the sign-in form reads them in the browser; the
 * server routes check the same values, so a switched-off way can't be used by calling its route directly.
 * Read through `process.env` by name so Next can inline them at build time.
 */
export const phoneSignInOn = process.env.NEXT_PUBLIC_SIGNIN_PHONE === "1";
export const googleSignInOn = process.env.NEXT_PUBLIC_SIGNIN_GOOGLE === "1";

/** The same switches read when called, for server routes (and their tests). */
export const phoneSignInEnabled = () => process.env.NEXT_PUBLIC_SIGNIN_PHONE === "1";
export const googleSignInEnabled = () => process.env.NEXT_PUBLIC_SIGNIN_GOOGLE === "1";
