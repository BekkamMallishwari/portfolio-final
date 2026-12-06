# ✨ Personal Portfolio — Bekkam Mallishwari

### A glimpse into my journey, creativity, and growth as a developer.

Welcome to my personal portfolio! This space represents who I am, what I build, what I learn, and how I continue growing as a technology enthusiast.

I'm **Bekkam Mallishwari**, an Information Technology undergraduate passionate about software development, full-stack engineering, artificial intelligence, and open-source contributions. My portfolio brings together my projects, experience, education, achievements, and the ideas I'm exploring along the way.

🌐 **Explore my portfolio:** [Visit the website](https://bekkammallishwari.github.io/portfolio-final/)

## About the portfolio

| Section | What you'll find |
| --- | --- |
| Home | Introduction and professional profile |
| Experience | Open-source contributions and leadership |
| Skills | Technologies and tools |
| Projects | Applications and ideas I've developed |
| GitHub Activity | Live contribution history |
| Education | Academic background |
| Achievements | Certifications and hackathon participation |
| Contact | Ways to connect and collaborate |

## Featured work

- **CampusConnect** — A campus platform for student and faculty accounts, profiles, notifications, and campus activities.
- **Weather App** — A weather dashboard with forecasts, location lookup, saved cities, and recommendations.
- **VelixAgent** — A terminal-based AI coding assistant with isolated workspaces and code review tools.

## Run locally

Use Node.js 20 or newer. Install dependencies and copy the environment template:

```sh
npm install
cp .env.example .env
```

Edit `.env` and set a unique admin username, a bcrypt password hash, and a random JWT secret of at least 32 characters. Generate a password hash with:

```sh
node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" 'your-private-password'
```

Start the server:

```sh
npm start
```

Open [the portfolio](http://localhost:3000/) or the [Admin Panel](http://localhost:3000/admin). Never commit `.env` or place secrets in browser code.

## Admin CMS

The protected Admin Panel supports editing portfolio sections, saving drafts, previewing draft changes, and publishing them. Draft content remains separate from public content until published. Admin credentials and the JWT signing key are read from environment variables.

The SQLite database is created at `portfolio.db` by default. Set `DATABASE_PATH` and `UPLOAD_DIR` to persistent storage locations when deploying. The server supports authenticated image uploads in JPEG, PNG, WebP, and GIF formats.

## Deployment

The included app uses a persistent Express server and SQLite. Deploy it to a Node.js host with persistent storage, such as a configured Render or Railway service, and set `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `DATABASE_PATH`, and `UPLOAD_DIR` in the provider's secret settings. Use HTTPS and a long, private admin password.

GitHub Pages can serve only the static portfolio; it cannot run the Admin API or SQLite database. Vercel's function filesystem is ephemeral and is not suitable for the included SQLite setup. A Vercel deployment requires a managed database and a Vercel-compatible API implementation.

## Interests

- Full-stack development
- Artificial intelligence and AI agents
- Data structures and algorithms
- Open-source contributions
- Software engineering and problem solving

## Connect

- **GitHub:** [BekkamMallishwari](https://github.com/BekkamMallishwari)
- **LinkedIn:** [Bekkam Mallishwari](https://www.linkedin.com/in/mallishwari-bekkam-90b9a2327/)
- **LeetCode:** [Mallishwari](https://leetcode.com/u/Mallishwari_2301/)
- **Portfolio:** [bekkammallishwari.github.io/portfolio-final](https://bekkammallishwari.github.io/portfolio-final/)
