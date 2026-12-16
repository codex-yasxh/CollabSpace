import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { Button, TextInput } from "../components/ui/index.js";
import { sanitizeRedirectUrl } from "../lib/urlUtils.js";

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [guestError, setGuestError] = useState<string | null>(null);
  const [guestLoading, setGuestLoading] = useState(false);

  const { login, guestLogin } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login(email, password);
      const next = sanitizeRedirectUrl(searchParams.get("next"));
      navigate(next, { replace: true });
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Couldn't sign in. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuestError(null);

    if (!guestName.trim()) {
      setGuestError("Please enter a display name.");
      return;
    }

    setGuestLoading(true);
    try {
      await guestLogin(guestName.trim());
      const next = sanitizeRedirectUrl(searchParams.get("next"));
      navigate(next, { replace: true });
    } catch (err) {
      if (err instanceof Error) {
        setGuestError(err.message);
      } else {
        setGuestError("Couldn't join as guest. Check your connection and try again.");
      }
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-fog flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-auth flex flex-col gap-6">
        {/* Wordmark */}
        <div className="text-center">
          <Link to="/" className="text-ui-lg font-serif font-semibold text-ink tracking-tight focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2">
            CollabSpace
          </Link>
        </div>

        {/* Form Container */}
        <div className="bg-paper border border-line rounded-control p-6">
          <h1 className="text-ui-md font-medium text-ink mb-4">Log in</h1>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <TextInput
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />

            <TextInput
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error ?? undefined}
            />

            <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
              Log in
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-ui-xs text-ink-soft">or</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={handleGuestSubmit} className="flex flex-col gap-3">
            <TextInput
              label="Guest display name"
              type="text"
              autoComplete="name"
              required
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Your name"
              hint="For shared links—creates a session without an email"
              error={guestError ?? undefined}
            />

            <Button type="submit" variant="secondary" loading={guestLoading} className="w-full">
              Continue as guest
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-line text-center">
            <p className="text-ui-xs text-ink-soft">
              No account?{" "}
              <Link
                to={`/register${searchParams.get("next") ? `?next=${encodeURIComponent(searchParams.get("next")!)}` : ""}`}
                className="text-ink font-medium hover:underline focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2"
              >
                Create one
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
