/**
 * The content of the sample Tutors cards' courses (sample-cards.ts), for the scenarios (ADR 0081), in the harness's
 * tutors-card-content/1 shape, and the files their made-up sites serve.
 */
const content = (id: string, files: Record<string, string>, assets: string[]) =>
  JSON.stringify({ schema: "tutors-card-content/1", id, origin: `https://${id}.netlify.app`, files, assets });

export const SAMPLE_TUTORS_CONTENT: Record<string, string> = {
  "full-stack-web": content(
    "full-stack-web",
    {
      "course.md": "# Full Stack Web Development\n\nBuild and deploy web applications with Node, Hapi and a database.\n",
      "unit-1/topic-01/topic.md": "# Git and GitHub\n\nVersion control from the first day.\n",
      "unit-1/topic-01/talk-1-git/talk.md": "# Why git\n\nHistory you can trust.\n",
      "unit-1/topic-01/note-1-cheats/note.md": "# Git cheat sheet\n\n![](img/branches.png)\n",
      "unit-1/topic-02/topic.md": "# JavaScript basics\n\nValues, functions and modules.\n",
    },
    ["unit-1/topic-01/talk-1-git/git.pdf", "unit-1/topic-01/note-1-cheats/img/branches.png", "unit-1/topic-01/topic.png"],
  ),
  "intro-databases": content(
    "intro-databases",
    {
      "course.md": "# Introduction to Databases\n\nRelational design and SQL.\n",
      "topic-01/topic.md": "# SQL queries\n\nSELECT, JOIN and GROUP BY.\n",
      "topic-01/talk-1/talk.md": "# Relational design\n\nTables, keys and normal forms.\n",
      "topic-01/joins-lab/01.00.md": "# Set up Postgres\n\nInstall it.\n",
      "topic-01/joins-lab/02.01.md": "# Inner joins\n\n![orders](img/orders.png)\n",
    },
    ["topic-01/talk-1/relational.pdf", "topic-01/joins-lab/img/orders.png", "topic-01/joins-lab/img/install.png"],
  ),
};

/** What the sample sites serve: every file but the git talk's PDF, which has gone. */
export const SAMPLE_TUTORS_FILES: Record<string, string> = {
  "https://full-stack-web.netlify.app/unit-1/topic-01/note-1-cheats/img/branches.png": "png:branches",
  "https://full-stack-web.netlify.app/unit-1/topic-01/topic.png": "png:topic",
  "https://intro-databases.netlify.app/topic-01/talk-1/relational.pdf": "pdf:relational",
  "https://intro-databases.netlify.app/topic-01/joins-lab/img/orders.png": "png:orders",
  "https://intro-databases.netlify.app/topic-01/joins-lab/img/install.png": "png:install",
};
