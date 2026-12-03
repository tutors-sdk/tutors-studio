/**
 * A few Tutors cards for the browser preview and the scenarios (ADR 0080), in the harness's tutors-card-catalogue/1
 * shape. The titles are made up; the preview never reaches the network.
 */
export const SAMPLE_TUTORS_CARDS = JSON.stringify({
  schema: "tutors-card-catalogue/1",
  source: "https://catalogue.tutors.dev",
  harvestedAt: "2026-12-01T06:23:00.000Z",
  harness: { version: "1.64.0" },
  courses: [
    {
      id: "full-stack-web",
      title: "Full Stack Web Development",
      summary: "Build and deploy web applications with Node, Hapi and a database.",
      img: null,
      icon: { type: "fluent:globe-24", color: "336699" },
      link: "https://tutors.dev/course/full-stack-web",
      credits: "Sample University",
      visits: 900,
      lastVisit: "2026-11-30T10:00:00Z",
      licence: null,
      reuse: "link",
      topics: [
        {
          id: "topic-01",
          path: "unit-1/topic-01",
          title: "Git and GitHub",
          summary: "Version control from the first day.",
          img: null,
          icon: null,
          link: "https://tutors.dev/topic/full-stack-web/unit-1/topic-01",
        },
        {
          id: "topic-02",
          path: "unit-1/topic-02",
          title: "JavaScript basics",
          summary: "Values, functions and modules.",
          img: null,
          icon: null,
          link: "https://tutors.dev/topic/full-stack-web/unit-1/topic-02",
        },
      ],
    },
    {
      id: "intro-databases",
      title: "Introduction to Databases",
      summary: "Relational design and SQL.",
      img: null,
      icon: null,
      link: "https://tutors.dev/course/intro-databases",
      credits: "Open Course Team",
      visits: 120,
      lastVisit: "2026-11-28T10:00:00Z",
      licence: "CC-BY-4.0",
      reuse: "licensed",
      topics: [
        {
          id: "topic-01",
          path: "topic-01",
          title: "SQL queries",
          summary: "SELECT, JOIN and GROUP BY.",
          img: null,
          icon: null,
          link: "https://tutors.dev/topic/intro-databases/topic-01",
        },
      ],
    },
  ],
  passed: [],
});
