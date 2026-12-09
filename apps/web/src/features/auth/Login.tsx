import { Link, Navigate, useSearchParams } from "react-router-dom";
import GoogleButton from "./GoogleButton";
import { useUser } from "./useUser";

const MESSAGES: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  expired: "That sign-in took too long. Please try again.",
  failed: "Google sign-in didn't work. Please try again.",
};

export default function Login() {
  const [params] = useSearchParams();
  const { user } = useUser();
  const returnTo = params.get("returnTo") ?? "/";
  if (user) return <Navigate to={returnTo} replace />;

  const problem = MESSAGES[params.get("signin") ?? ""];
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white/70 p-8 text-center shadow-lg backdrop-blur">
        <img src="/logo.png" alt="" className="mx-auto mb-4 h-12 w-auto" />
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="mt-2 mb-6 text-sm text-gray-600">
          Follow teams, get your games in one calendar, and keep them on every device.
        </p>
        {problem && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{problem}</p>}
        <GoogleButton returnTo={returnTo} />
        <p className="mt-6 text-xs text-gray-500">
          We only get your name, email and photo from Google.
        </p>
        <Link to="/" className="mt-4 inline-block text-sm text-gray-600 underline">Back to the site</Link>
      </div>
    </div>
  );
}
