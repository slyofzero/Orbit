# Turning on online courses (Firebase, free plan)

Without this, Orbit works fully and courses travel as files. With it, students join with a code, and work, marks and posts travel by themselves. It takes about 15 minutes, once.

You need a Google account and this repository on your computer. **You don't need a card.** Firebase moves its buttons around now and then, so a name may differ a little from what is written here.

🔴 **Stay on the Spark (free) plan.** Don't press "Upgrade" and don't add a billing account. Orbit uses nothing that needs one. On Spark, reaching a limit stops the online part until the next day; it never costs money.

## 1. Make the project

1. Open <https://console.firebase.google.com> and sign in.
2. Press **Create a project** (or Add project). Give it a name, such as `my-orbit`.
3. Google Analytics: turn it **off**. Orbit doesn't use it.
4. Press **Create project**, wait, then **Continue**. The plan shown should be **Spark**.

## 2. Turn on signing in

1. In the menu on the left, open **Authentication** (it may be under Build or Security). Press **Get started**.
2. On the **Sign-in method** tab, choose **Google**, switch it on, pick your support email, and press **Save**.
3. Press **Add new provider**, choose **Email/Password**, switch on the first switch only, and press **Save**.

## 3. Make the database

1. In the menu, open **Firestore Database** (Firestore) and press **Create database**.
2. If it asks for an edition, choose **Standard**.
3. Leave the database ID as `(default)`. 🔴 Only the default database is free.
4. Pick a location near your students. It can't be changed later.
5. Choose **production mode**, which keeps everybody out until step 5 below, then press **Create**.

## 4. Get the four values

1. Click the gear beside **Project Overview**, then **Project settings**.
2. Under **Your apps**, press the web icon `</>`. Give it a nickname such as `Orbit`. Leave **Firebase Hosting** unticked. Press **Register app**.
3. You see a `firebaseConfig` with these four values among others:

| In `firebaseConfig` | Name in Orbit |
| --- | --- |
| `apiKey` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `authDomain` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
| `appId` | `NEXT_PUBLIC_FIREBASE_APP_ID` |

They aren't passwords: every visitor's browser gets them. What protects the data are the rules in the next step.

## 5. Put the rules up

🔴 Don't skip this. The rules decide who can read and change what, and nothing works before they are there.

In a terminal, in Orbit's folder:

```bash
bunx firebase-tools@15 login
```

A browser window opens. Sign in with the same Google account. Then, with your own project ID instead of `YOUR-PROJECT-ID`:

```bash
bunx firebase-tools@15 deploy --only firestore --project YOUR-PROJECT-ID
```

It ends with "Deploy complete!". The same command also sets up the one index Orbit needs, which can take a few minutes to be ready. Until then, students may see that marks can't be fetched.

Run it again whenever `firestore.rules` or `firestore.indexes.json` changes.

## 6. Try it on your computer

1. Copy `.env.example` to a new file named `.env.local` in the same folder.
2. Fill in the four values after the `=` signs, without quotes. Leave the emulator line empty.
3. Stop `bun run dev` and start it again.
4. Open <http://localhost:3000/courses>, make a course, add something, and open **Share**. It now shows **Share it online**.

`.env.local` is ignored by git, so it stays on your computer.

## 7. Turn it on for the live site

1. On <https://vercel.com>, open the Orbit project, then **Settings**, then **Environment Variables**.
2. Add the same four names with their values. Tick **Production**, and **Preview** if preview sites should be online too.
3. Go to **Deployments**, open the menu of the newest one, and press **Redeploy**. The values are built into the pages, so they only count from the next deployment on.
4. Back in Firebase: **Authentication**, then **Settings**, then **Authorized domains**, then **Add domain**. Add your site's address without `https://`, such as `my-orbit.vercel.app`. Without this, Google sign-in says the address isn't allowed. `localhost` may be missing from the list; add it if signing in fails on your computer.

Each preview site has an address of its own, so Google sign-in there needs that address added too. Email and password works without it.

## 8. Check it

1. Put a course online from your normal window.
2. Open the invite link in a private window of Chrome or Edge, or another browser profile, and join with another email. (Firefox's private windows can't keep Orbit's data.)
3. Hand something in there. It should show up under **Work** in the first window by itself.

## What the free plan gives

| | Free |
| --- | --- |
| Space | 1 GB for all courses together, PDFs included |
| Reads | 50,000 a day |
| Writes | 20,000 a day |
| Deletes | 20,000 a day |
| Downloads | 10 GB a month |

The daily counts start again around midnight Pacific time. When one is used up, Orbit says so, keeps everything in the browser, and sends it once the online part is back. A 10 MB PDF is about 12 reads for each student, once. Usage is shown in the Firebase console under Firestore → **Usage**.

## When something is wrong

| What you see | What to do |
| --- | --- |
| "Online courses aren't connected yet" | One of the four values is missing, or the site wasn't built again after adding them |
| "This address isn't allowed to sign in yet" | Step 7.4 |
| "This way to sign in isn't turned on" | Step 2 |
| Everything is refused right after setup | Step 5 |
| The invite link finds nothing | The course is offline, or the site and your computer use different projects |

## Trying it without a project

Firebase has emulators that run on your computer, with no account. They need Java 21 or newer.

```bash
bun run firebase:test
```

To click through the app against them, put `demo`, `demo`, `demo-orbit` and `demo` in the four values, `127.0.0.1` in `NEXT_PUBLIC_FIREBASE_EMULATOR`, and keep this running beside `bun run dev`:

```bash
bunx firebase-tools@15 emulators:start --project demo-orbit
```

## Turning it off

Remove the four values and deploy again. Courses in the browsers stay, and files work as before. To delete what is online, use **Take it offline** on each course's Share page first, or delete the project in Firebase.
