import { Link } from "react-router-dom";

const UPDATED = "December 10, 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 space-y-2 text-gray-700 leading-relaxed">{children}</div>
    </section>
  );
}

export default function Privacy() {
  return (
    <main className="min-h-screen px-4 py-12">
      <article className="mx-auto max-w-2xl rounded-3xl bg-white/70 p-8 shadow-sm backdrop-blur">
        <Link to="/" className="text-sm text-gray-600 underline">← Sport Scheduler</Link>
        <h1 className="mt-4 text-3xl font-bold">Privacy policy</h1>
        <p className="mt-1 text-sm text-gray-500">Last updated {UPDATED}</p>

        <p className="mt-6 text-gray-700 leading-relaxed">
          Sport Scheduler helps you find games for the teams and leagues you follow and add them to
          your calendar. We collect as little as we can, we never sell your data, and we don't use
          advertising or tracking cookies.
        </p>

        <Section title="If you sign in with Google">
          <p>
            Google shares only your <b>name, email address, profile photo</b> and an account id with us.
            We don't get your password, and we don't get access to your Gmail, Calendar, contacts or
            any other Google data.
          </p>
          <p>
            We keep that, plus what you choose in the app (for example the teams you follow), so the
            site works the same on all your devices.
          </p>
        </Section>

        <Section title="Cookies">
          <p>
            When you sign in we set one cookie that keeps you signed in. It holds a random id, nothing
            else, and expires after 30 days without a visit. Signing out ends it immediately. The site
            also remembers a few display choices in your browser.
          </p>
        </Section>

        <Section title="Follows">
          <p>
            If you're not signed in, the teams and leagues you follow are kept only in your browser.
            If you are, they're kept with your account. Each time anyone follows a team or league we
            add one to that team's or league's count, which ranks the popular picks; the count holds
            nothing about who followed.
          </p>
        </Section>

        <Section title="Location">
          <p>
            Only if you press "Use my location": your browser shares your position, and we send it to
            BigDataCloud's geocoding service to find your country. The country is kept in your browser
            to show popular teams there; it isn't sent to us.
          </p>
        </Section>

        <Section title="Where the data is kept">
          <p>
            On our server in the EU (Hetzner) and in our database (MongoDB Atlas). Game data comes
            from API-Sports; nothing about you is sent to them.
          </p>
        </Section>

        <Section title="Deleting your data">
          <p>
            You can delete your account at any time, and it deletes everything linked to it. A button
            for this is coming to the account menu; until then, contact us through the support email
            shown on Google's sign-in screen and we'll do it.
          </p>
        </Section>

        <Section title="Changes">
          <p>If this policy changes, we'll update this page and the date at the top.</p>
        </Section>
      </article>
    </main>
  );
}
