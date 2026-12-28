import type { SkillLibrary } from "../engine/skill-dsl/language.ts";

export const builtinSkillLibrary = {
  "version": 2,
  "heroes": [
    {
      "versionKey": "msgs-2086-classic",
      "runtimeName": "貂蝉",
      "skills": [
        {
          "key": "闭月",
          "title": "闭月",
          "source": {
            "url": "https://wiki.biligame.com/msgs/index.php?curid=2086",
            "revision": null
          },
          "rules": [
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                }
              ],
              "replace": null,
              "point": "end",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 1,
              "body": {
                "ask": {
                  "yes": {
                    "batch": {
                      "items": [
                        {
                          "act": {
                            "effect": "announce"
                          }
                        },
                        {
                          "act": {
                            "effect": {
                              "draw": {
                                "who": "owner",
                                "n": 1
                              }
                            }
                          }
                        }
                      ]
                    }
                  },
                  "no": "skip"
                }
              },
              "bindTo": {
                "general": {
                  "name": "貂蝉"
                }
              }
            }
          ]
        }
      ]
    },
    {
      "versionKey": "msgs-367-classic",
      "runtimeName": "黄月英",
      "skills": [
        {
          "key": "集智",
          "title": "集智",
          "source": {
            "url": "https://wiki.biligame.com/msgs/index.php?curid=367",
            "revision": null
          },
          "rules": [
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                },
                {
                  "family": {
                    "name": "锦囊"
                  }
                }
              ],
              "replace": null,
              "point": "使用时",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 2,
              "body": {
                "ask": {
                  "yes": {
                    "batch": {
                      "items": [
                        {
                          "act": {
                            "effect": "announce"
                          }
                        },
                        {
                          "act": {
                            "effect": {
                              "draw": {
                                "who": "owner",
                                "n": 1
                              }
                            }
                          }
                        }
                      ]
                    }
                  },
                  "no": "skip"
                }
              },
              "bindTo": {
                "general": {
                  "name": "黄月英"
                }
              }
            }
          ]
        }
      ]
    },
    {
      "versionKey": "msgs-561-classic",
      "runtimeName": "陆逊",
      "skills": [
        {
          "key": "连营",
          "title": "连营",
          "source": {
            "url": "https://wiki.biligame.com/msgs/index.php?curid=561",
            "revision": null
          },
          "rules": [
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                }
              ],
              "replace": null,
              "point": "失去最后手牌后",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 3,
              "body": {
                "ask": {
                  "yes": {
                    "batch": {
                      "items": [
                        {
                          "act": {
                            "effect": "announce"
                          }
                        },
                        {
                          "act": {
                            "effect": {
                              "draw": {
                                "who": "owner",
                                "n": 1
                              }
                            }
                          }
                        }
                      ]
                    }
                  },
                  "no": "skip"
                }
              },
              "bindTo": {
                "general": {
                  "name": "陆逊"
                }
              }
            }
          ]
        }
      ]
    },
    {
      "versionKey": "msgs-1602-classic",
      "runtimeName": "孙尚香",
      "skills": [
        {
          "key": "枭姬",
          "title": "枭姬",
          "source": {
            "url": "https://wiki.biligame.com/msgs/index.php?curid=1602",
            "revision": null
          },
          "rules": [
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                }
              ],
              "replace": null,
              "point": "离开装备区后",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 4,
              "body": {
                "ask": {
                  "yes": {
                    "batch": {
                      "items": [
                        {
                          "act": {
                            "effect": "announce"
                          }
                        },
                        {
                          "act": {
                            "effect": {
                              "draw": {
                                "who": "owner",
                                "n": 2
                              }
                            }
                          }
                        }
                      ]
                    }
                  },
                  "no": "skip"
                }
              },
              "bindTo": {
                "general": {
                  "name": "孙尚香"
                }
              }
            }
          ]
        }
      ]
    },
    {
      "versionKey": "msgs-1416-classic",
      "runtimeName": "周瑜",
      "skills": [
        {
          "key": "英姿",
          "title": "英姿",
          "source": {
            "url": "https://wiki.biligame.com/msgs/index.php?curid=1416",
            "revision": null
          },
          "rules": [
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                }
              ],
              "replace": null,
              "point": "draw",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 6,
              "body": {
                "ask": {
                  "yes": {
                    "batch": {
                      "items": [
                        {
                          "act": {
                            "effect": "announce"
                          }
                        },
                        {
                          "act": {
                            "effect": {
                              "mark": {
                                "n": 6
                              }
                            }
                          }
                        }
                      ]
                    }
                  },
                  "no": "skip"
                }
              },
              "bindTo": {
                "general": {
                  "name": "周瑜"
                }
              }
            },
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                },
                {
                  "marked": {
                    "n": 6
                  }
                }
              ],
              "replace": {
                "add": {
                  "n": 1
                }
              },
              "point": "@drawCount",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 7,
              "body": "skip",
              "bindTo": {
                "general": {
                  "name": "周瑜"
                }
              }
            }
          ]
        }
      ]
    },
    {
      "versionKey": "msgs-363-classic",
      "runtimeName": "马超",
      "skills": [
        {
          "key": "马术",
          "title": "马术",
          "source": {
            "url": "https://wiki.biligame.com/msgs/index.php?curid=363",
            "revision": null
          },
          "rules": [
            {
              "requireAll": [
                {
                  "isActor": {
                    "who": "owner"
                  }
                }
              ],
              "replace": {
                "add": {
                  "n": -1
                }
              },
              "point": "@distance",
              "order": {
                "priority": 0,
                "layer": 0,
                "later": false
              },
              "id": 8,
              "body": "skip",
              "bindTo": {
                "general": {
                  "name": "马超"
                }
              }
            }
          ]
        }
      ]
    },
    {
      "versionKey": "msgs-351-classic",
      "runtimeName": "张飞",
      "skills": [{
        "key": "咆哮",
        "title": "咆哮",
        "source": {"url": "https://wiki.biligame.com/msgs/index.php?curid=351", "revision": null},
        "rules": [{
          "id": 9,
          "point": "@unlimitedUse",
          "bindTo": {"skill": {"name": "咆哮"}},
          "order": {"priority": 0, "layer": 0, "later": false},
          "requireAll": [{"isActor": {"who": "owner"}}, {"isCard": {"name": "杀"}}],
          "replace": {"set": {"n": 1}},
          "body": "skip"
        }]
      }]
    }
  ]
} as const satisfies SkillLibrary;

export const builtinCardRules = [
  {
    "requireAll": [],
    "replace": null,
    "point": "卡牌效果",
    "order": {
      "priority": 0,
      "layer": 2,
      "later": false
    },
    "id": 5,
    "body": {
      "act": {
        "effect": {
          "draw": {
            "who": "owner",
            "n": 2
          }
        }
      }
    },
    "bindTo": {
      "card": {
        "name": "无中生有"
      }
    }
  }
] as const;

export const builtinCaptions = [
  {
    "title": "闭月",
    "id": 1,
    "description": "结束阶段可以摸一张牌。"
  },
  {
    "title": "集智",
    "id": 2,
    "description": "使用普通锦囊时可以摸一张牌。"
  },
  {
    "title": "连营",
    "id": 3,
    "description": "失去最后的手牌后可以摸一张牌。"
  },
  {
    "title": "枭姬",
    "id": 4,
    "description": "失去装备区的牌后可以摸两张牌。"
  },
  {
    "title": "无中生有",
    "id": 5,
    "description": "摸两张牌。"
  },
  {
    "title": "英姿",
    "id": 6,
    "description": "摸牌阶段可以多摸一张牌。"
  },
  {
    "title": "马术",
    "id": 8,
    "description": "计算你与其他角色的距离时减一。"
  },
  {
    "title": "咆哮",
    "id": 9,
    "description": "使用杀无次数限制；仍须满足使用许可、明确次数上限及距离限制。"
  }
] as const;
