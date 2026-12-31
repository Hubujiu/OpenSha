// Historical stock rules from ab1611c3ee12f29cc093ddf16306abdce7dc0f68.
export const legacyStockPack = {
  "version": 1,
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
            "seq": {
              "rest": {
                "act": {
                  "effect": {
                    "draw": {
                      "who": "owner",
                      "n": 1
                    }
                  }
                }
              },
              "first": {
                "act": {
                  "effect": "announce"
                }
              }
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
    },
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
            "seq": {
              "rest": {
                "act": {
                  "effect": {
                    "draw": {
                      "who": "owner",
                      "n": 1
                    }
                  }
                }
              },
              "first": {
                "act": {
                  "effect": "announce"
                }
              }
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
    },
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
            "seq": {
              "rest": {
                "act": {
                  "effect": {
                    "draw": {
                      "who": "owner",
                      "n": 1
                    }
                  }
                }
              },
              "first": {
                "act": {
                  "effect": "announce"
                }
              }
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
    },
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
            "seq": {
              "rest": {
                "act": {
                  "effect": {
                    "draw": {
                      "who": "owner",
                      "n": 2
                    }
                  }
                }
              },
              "first": {
                "act": {
                  "effect": "announce"
                }
              }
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
    },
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
    },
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
            "seq": {
              "rest": {
                "act": {
                  "effect": {
                    "mark": {
                      "n": 6
                    }
                  }
                }
              },
              "first": {
                "act": {
                  "effect": "announce"
                }
              }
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
    },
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
  ],
  "labels": [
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
    }
  ]
} as const;

// A fixed content-version contract, independent of the current built-in pack.
// Future rules do not automatically become accepted upgrade destinations.
export const legacyStockMigration = {
  source:legacyStockPack,
  addedRules:[{
    requireAll:[{isActor:{who:"owner"}},{isCard:{name:"杀"}}],
    replace:{set:{n:1}},
    point:"@unlimitedUse",
    order:{priority:0,layer:0,later:false},
    id:9,
    body:"skip",
    bindTo:{skill:{name:"咆哮"}},
  }],
  addedLabels:[{title:"咆哮",id:9,description:"使用杀无次数限制；仍须满足使用许可、明确次数上限及距离限制。"}],
  // Bind the exact edition used by old saves to its one approved successor.
  // This list never selects a live skill or registers a rule.
  ownership:[[1,"闭月"],[2,"集智"],[3,"连营"],[4,"枭姬"],[6,"英姿"],[7,"英姿"],[8,"马术"]],
} as const;
