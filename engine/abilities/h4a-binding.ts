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
  },
  {
  "versionKey": "msgs-3300-classic",
  "name": "满宠",
  "hp": 3,
  "revision": 21351,
  "skills": [
    {
      "versionKey": "msgs-3300-classic",
      "id": "sk-3301",
      "key": "msgs-3300-classic/sk-3301",
      "title": "峻刑"
    },
    {
      "versionKey": "msgs-3300-classic",
      "id": "sk-3302",
      "key": "msgs-3300-classic/sk-3302",
      "title": "御策"
    }
  ]
}
] as const;
export const fourthASkills = [...fourthA[0].skills,...fourthA[1].skills,...fourthA[2].skills];
