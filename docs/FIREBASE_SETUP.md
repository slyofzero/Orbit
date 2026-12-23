# Turning on online courses (Firebase, free plan)

Without this, Orbit works fully and courses travel as files. With it, students join with a code, and work, marks and posts travel by themselves. It takes about 10 minutes, once.

How it fits together: a browser asks **Orbit's own backend** (`app/api/courses`, which runs on Vercel with the rest of the site), and only the backend reads and writes the **database** (Firestore). Accounts are Orbit's own: a username and a password. Firebase's sign-in isn't used, so leave **Authentication** off.

You need a Google account for the Firebase console. **You don't need a card.** Firebase moves its buttons around now and then, so a name may differ a little from what is written here.

🔴 **Stay on the Spark (free) plan.** Don't press "Upgrade" and don't add a billing account. On Spark, reaching a limit stops the online part until the next day; it never costs money.

## 1. Make the project and its database

1. Open <https://console.firebase.google.com>, press **Create a project**, and give it a name. Google Analytics: **off**.
2. In the menu, open **Firestore Database** and press **Create database**. If it asks for an edition, choose **Standard**.
3. Leave the database ID as `(default)`. Only the default database is free.
4. Location: **Mumbai (asia-south1)**, or near your students. It can't be changed later. For another place, also change `preferredRegion` in `app/api/courses/[action]/route.ts` to the Vercel region beside it.
5. Choose **production mode**, which keeps every browser out, and press **Create**. It stays that way: `firestore.rules` says the same.

## 2. Get the private key

1. Click the gear beside **Project Overview**, then **Project settings**, then the **Service accounts** tab.
2. Press **Generate new private key**. A `.json` file is downloaded.

🔴 **This file opens the whole database.** Never commit it, post it, or paste it into a chat. If it ever got out, make a new one, put it in both places below, and delete the old one in Google Cloud (**IAM & Admin → Service accounts → Keys**).

## 3. Try it on your computer

1. Copy `.env.example` to a new file named `.env.local`. Git ignores it.
2. Put the key file's text after `FIREBASE_SERVICE_ACCOUNT=`, on **one line** between single quotes. This does it for you in PowerShell, in Orbit's folder, with the path of your own file:

   ```powershell
   "FIREBASE_SERVICE_ACCOUNT='" + (Get-Content -Raw "C:\path\to\key.json" | ConvertFrom-Json | ConvertTo-Json -Compress) + "'" | Out-File -Encoding ascii .env.local
   ```

3. `bun run firebase:try` sends a whole made-up class through your database and removes it again. It ends with `ALL OK`.
4. Start `bun run dev` again and open <http://localhost:3000/courses>. A course's **Share** page now has **Share it online**.

## 4. Turn it on for the live site

1. On <https://vercel.com>, open the Orbit project, then **Settings**, then **Environment Variables**.
2. Add `FIREBASE_SERVICE_ACCOUNT` with the text of the key file (here without the quotes; several lines are fine). Mark it as **Sensitive** if it offers that. Tick **Production**, and **Preview** if preview sites should be online too: they then use the same courses and accounts.
3. **Deployments** → the newest one → **Redeploy**. The pages learn that the online part is there when the site is built.

🔴 Never give it a name that starts with `NEXT_PUBLIC_`: that sends it to every visitor.

## 5. Check it

1. Put a course online from your normal window. Make an account when it asks, and keep the recovery code.
2. Open the invite link in a private window of Chrome or Edge, or another browser profile, and join with another account. (Firefox's private windows can't keep Orbit's data.)
3. Hand something in there. It shows up under **Work** in the first window within half a minute.

## Somebody forgot their password

- **With the recovery code** they got when they made the account: Sign in → **Forgot the password**.
- **Without it**: `bun run courses:recover USERNAME` on your computer prints a new code to give them. Be sure it is really them: the code lets its holder into the account.

## What the free plan gives

| | Free |
| --- | --- |
| Space | 1 GB for all courses together, PDFs included |
| Reads | 50,000 a day |
| Writes | 20,000 a day |
| Deletes | 20,000 a day |
| Downloads | 10 GB a month |

The daily counts start again around midnight Pacific time. When one is used up, Orbit says so, keeps everything in the browser, and sends it later. A 10 MB PDF is about 15 reads for each student, once. Usage is shown in the Firebase console under Firestore → **Usage**. Vercel's free plan has limits on requests and time of its own (project → **Usage**).

## When something is wrong

| What you see | What to do |
| --- | --- |
| "Online courses aren't connected yet" | The key is missing, or the site wasn't built again after adding it |
| "Something went wrong online" every time | The key can't be read or was deleted. Vercel → the project → **Logs** says which |
| The invite link finds nothing | The course is offline, or the site and your computer use different projects |
| Everybody is signed out | The private key was changed: it also signs the sign-ins. They sign in again |

## Trying it without a project

`bun run firebase:test` does what `firebase:try` does, with Firestore's emulator on your computer and no account. It needs Java 21 or newer.

## Turning it off

Use **Take it offline** on each course's Share page, then remove `FIREBASE_SERVICE_ACCOUNT` and deploy again. Courses in the browsers stay, and files work as before.
