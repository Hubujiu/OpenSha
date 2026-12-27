// Exact independent H3 source revisions; classic identity only.
export const fourthA = [
  {
    "versionKey": "msgs-2846-classic",
    "name": "郭淮",
    "hp": 4,
    "revision": 33756,
    "skills": [
      {
        "versionKey": "msgs-2846-classic",
        "id": "sk-2847",
        "key": "msgs-2846-classic/sk-2847",
        "title": "精策"
      }
    ]
  },
  {
    "versionKey": "msgs-1642-classic",
    "name": "曹真",
    "hp": 4,
    "revision": 26191,
    "skills": [
      {
        "versionKey": "msgs-1642-classic",
        "id": "sk-1664",
        "key": "msgs-1642-classic/sk-1664",
        "title": "司敌"
      }
    ]
  }
] as const;
export const fourthASkills = [...fourthA[0].skills,...fourthA[1].skills];
