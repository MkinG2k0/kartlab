import type { Project } from '../../model/model'

export const crossBuggy: Project = {
  "id": "0bc9a32b-8e61-436e-bf75-1a8e6669e3fa",
  "name": "Cross Buggy",
  "date": 1797610283611,
  "groups": {
    "f860ac43-f03e-48a2-962e-c3dfeef55d91": "Каркас безопасности",
    "2ea690b3-ad09-4e59-bfb6-1305ad9c0453": "Шасси и основание",
    "acd3dfe8-032e-4546-ab57-743f59347027": "Защита и обвес",
    "e876237d-9f1a-453a-b07b-6670f04bb944": "Подвеска и привод",
    "07071df8-d485-43ab-9f5a-bf89b6d7019f": "Силовая установка",
    "6386fe1e-555a-48dd-a916-4ece04076b89": "Кокпит и управление",
    "7c49fdbf-86d7-40c4-90eb-efd766abc80f": "Магистрали и жгуты"
  },
  "joints": [
    {
      "mode": "auto",
      "gap": 0,
      "caps": false
    }
  ],
  "pins": [
    {
      "id": "74dc238a-bd24-4087-8657-a191390a92c8",
      "nodes": [
        {
          "part": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
          "index": 0
        },
        {
          "part": "02879b36-dd34-4dad-8da6-f35307b905a4",
          "index": 1
        },
        {
          "part": "0165585d-229d-4869-882d-f2e557f22e3a",
          "index": 1
        }
      ]
    },
    {
      "id": "2156fd24-7eca-49d9-8913-3f4e53ae496f",
      "nodes": [
        {
          "part": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
          "index": 1
        },
        {
          "part": "f5455b9a-41a0-4875-b6b1-8287f27f7f17",
          "index": 1
        },
        {
          "part": "e43837ce-33da-49e9-8e9f-7e208d8b9521",
          "index": 0
        }
      ]
    },
    {
      "id": "9f0f9a06-12a7-4564-a45e-ad46b8736b60",
      "nodes": [
        {
          "part": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
          "index": 2
        },
        {
          "part": "b550ec95-705a-47d6-a41a-443c17687ee6",
          "index": 1
        },
        {
          "part": "74eb1cc1-046d-4e01-afc4-1dce4e8cd216",
          "index": 0
        }
      ]
    },
    {
      "id": "4c0a8f5f-a899-4fa8-b1a3-0ea89141f459",
      "nodes": [
        {
          "part": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
          "index": 3
        },
        {
          "part": "5181be5d-108e-41e5-9af1-9fd4761a052f",
          "index": 1
        },
        {
          "part": "11adc1e1-4ee6-47e8-8382-2f3566f7052d",
          "index": 1
        },
        {
          "part": "726ecf75-3fd7-481d-b0e8-42e53f5b6af5",
          "index": 0
        }
      ]
    },
    {
      "id": "3c358531-42d4-4998-b80e-6885682d06b6",
      "nodes": [
        {
          "part": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
          "index": 4
        },
        {
          "part": "e7197b50-f937-48d6-80dd-4a615a4815d3",
          "index": 1
        },
        {
          "part": "27731954-f34f-4644-ab7d-1094a9983588",
          "index": 0
        },
        {
          "part": "58c66bf1-c7b4-4bbf-9590-5be56bed6634",
          "index": 0
        }
      ]
    },
    {
      "id": "725a21ce-a89e-4065-aade-237f91eb6cdc",
      "nodes": [
        {
          "part": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
          "index": 5
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 4
        },
        {
          "part": "35047fa0-3a91-45a6-bfcd-368b9e38036c",
          "index": 1
        }
      ]
    },
    {
      "id": "b6a0dbf1-112c-4979-83c5-0a2393c78bc3",
      "nodes": [
        {
          "part": "874d6f7d-9c27-4271-8fde-9403e14db70a",
          "index": 0
        },
        {
          "part": "4dd8c300-c279-4793-a0f7-100b6fb9f77d",
          "index": 1
        },
        {
          "part": "0165585d-229d-4869-882d-f2e557f22e3a",
          "index": 0
        }
      ]
    },
    {
      "id": "d82c66a0-845b-4014-8df0-16b9c0d5cd1b",
      "nodes": [
        {
          "part": "874d6f7d-9c27-4271-8fde-9403e14db70a",
          "index": 1
        },
        {
          "part": "f5455b9a-41a0-4875-b6b1-8287f27f7f17",
          "index": 0
        },
        {
          "part": "57279aa5-0dfd-4a67-a406-fc4697b29230",
          "index": 0
        }
      ]
    },
    {
      "id": "7a97c72c-acf6-407a-aa3f-8f90cfd68e4f",
      "nodes": [
        {
          "part": "874d6f7d-9c27-4271-8fde-9403e14db70a",
          "index": 2
        },
        {
          "part": "b550ec95-705a-47d6-a41a-443c17687ee6",
          "index": 0
        },
        {
          "part": "82f8d4a6-2991-4296-943c-8568d6c5b1f4",
          "index": 0
        }
      ]
    },
    {
      "id": "8e87e5bb-a9e0-4ad0-89b8-beee839e6c4c",
      "nodes": [
        {
          "part": "874d6f7d-9c27-4271-8fde-9403e14db70a",
          "index": 3
        },
        {
          "part": "5181be5d-108e-41e5-9af1-9fd4761a052f",
          "index": 0
        },
        {
          "part": "e5a8c4c5-bc4b-4741-976d-e05e07239a1c",
          "index": 0
        }
      ]
    },
    {
      "id": "01dd1b4f-ef75-48d5-ad15-dc87a8cd52af",
      "nodes": [
        {
          "part": "874d6f7d-9c27-4271-8fde-9403e14db70a",
          "index": 4
        },
        {
          "part": "e7197b50-f937-48d6-80dd-4a615a4815d3",
          "index": 0
        },
        {
          "part": "11adc1e1-4ee6-47e8-8382-2f3566f7052d",
          "index": 0
        },
        {
          "part": "30ebe9ab-fd14-4737-bfb3-f120622d02cf",
          "index": 0
        },
        {
          "part": "54da62bb-c254-4d7e-a632-566028397428",
          "index": 0
        }
      ]
    },
    {
      "id": "e672d4f4-be94-42bd-b8f8-7b4652c2ab0d",
      "nodes": [
        {
          "part": "874d6f7d-9c27-4271-8fde-9403e14db70a",
          "index": 5
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 9
        },
        {
          "part": "35047fa0-3a91-45a6-bfcd-368b9e38036c",
          "index": 0
        }
      ]
    },
    {
      "id": "7f41089c-6bd2-456f-8c43-f625e2bdec58",
      "nodes": [
        {
          "part": "3d72d817-a4b4-4144-9fae-c7896274d8b3",
          "index": 0
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 1
        },
        {
          "part": "54badbc2-840b-4eee-b1e2-77848fc0b3b9",
          "index": 3
        }
      ]
    },
    {
      "id": "8881f16f-a693-4e50-8a60-c696732366b3",
      "nodes": [
        {
          "part": "3d72d817-a4b4-4144-9fae-c7896274d8b3",
          "index": 1
        },
        {
          "part": "ba2b4192-1576-4163-ad32-3818efec0826",
          "index": 0
        },
        {
          "part": "f2e235e0-d32d-4940-b674-c3aee6fa6fe7",
          "index": 1
        }
      ]
    },
    {
      "id": "7b4bad2b-3b8b-460b-8bef-cbe565801aaf",
      "nodes": [
        {
          "part": "98900020-d3df-4437-8a82-389e1ad70ea7",
          "index": 0
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 0
        },
        {
          "part": "54badbc2-840b-4eee-b1e2-77848fc0b3b9",
          "index": 0
        }
      ]
    },
    {
      "id": "b2c250c2-3926-410b-a0c4-5f32bbfcd652",
      "nodes": [
        {
          "part": "98900020-d3df-4437-8a82-389e1ad70ea7",
          "index": 1
        },
        {
          "part": "08bb953d-da30-4655-89f5-6024573129a3",
          "index": 0
        },
        {
          "part": "f2e235e0-d32d-4940-b674-c3aee6fa6fe7",
          "index": 0
        }
      ]
    },
    {
      "id": "ab1727ab-47ba-424a-85f8-c5ee40666f70",
      "nodes": [
        {
          "part": "02879b36-dd34-4dad-8da6-f35307b905a4",
          "index": 0
        },
        {
          "part": "45b1ea4e-7bc5-474d-ba77-b0bc59f9bf16",
          "index": 1
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 2
        },
        {
          "part": "d3b9869e-9b04-43c0-9556-9bf5406b01fa",
          "index": 1
        }
      ]
    },
    {
      "id": "91b3e9db-6f9e-41d1-9d13-549464fddecc",
      "nodes": [
        {
          "part": "4dd8c300-c279-4793-a0f7-100b6fb9f77d",
          "index": 0
        },
        {
          "part": "66bf3511-5991-42e7-97d1-4de96e7cca82",
          "index": 1
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 11
        },
        {
          "part": "d3b9869e-9b04-43c0-9556-9bf5406b01fa",
          "index": 0
        }
      ]
    },
    {
      "id": "f245470d-1a1e-4333-99a2-6c283a0b1567",
      "nodes": [
        {
          "part": "74eb1cc1-046d-4e01-afc4-1dce4e8cd216",
          "index": 1
        },
        {
          "part": "82f8d4a6-2991-4296-943c-8568d6c5b1f4",
          "index": 1
        }
      ]
    },
    {
      "id": "c19351e6-a273-41bf-9250-4a7411b94a90",
      "nodes": [
        {
          "part": "e43837ce-33da-49e9-8e9f-7e208d8b9521",
          "index": 1
        },
        {
          "part": "45b1ea4e-7bc5-474d-ba77-b0bc59f9bf16",
          "index": 0
        },
        {
          "part": "ff846883-82ef-429e-88a8-50f8601a7590",
          "index": 0
        }
      ]
    },
    {
      "id": "e2a4feac-4eee-4f00-b3fc-248f703dacf9",
      "nodes": [
        {
          "part": "57279aa5-0dfd-4a67-a406-fc4697b29230",
          "index": 1
        },
        {
          "part": "66bf3511-5991-42e7-97d1-4de96e7cca82",
          "index": 0
        },
        {
          "part": "9b07f2bc-1873-471e-984d-42170e26a85a",
          "index": 0
        }
      ]
    },
    {
      "id": "deda354d-ff3a-4e1e-b9d0-b1b103fdae3b",
      "nodes": [
        {
          "part": "23b937bc-0588-4b2d-8876-1d9baa702cbb",
          "index": 0
        },
        {
          "part": "27731954-f34f-4644-ab7d-1094a9983588",
          "index": 1
        },
        {
          "part": "ff846883-82ef-429e-88a8-50f8601a7590",
          "index": 1
        }
      ]
    },
    {
      "id": "3e5fcd96-b308-47c1-a5ea-9ef8b9e4c0e6",
      "nodes": [
        {
          "part": "23b937bc-0588-4b2d-8876-1d9baa702cbb",
          "index": 1
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 3
        },
        {
          "part": "33d70e74-8551-4b61-8518-8b1812348598",
          "index": 1
        }
      ]
    },
    {
      "id": "95f146af-c6f1-4e85-ad36-95db657a29b8",
      "nodes": [
        {
          "part": "1437998b-2464-496f-9055-e09e4936eb1e",
          "index": 0
        },
        {
          "part": "30ebe9ab-fd14-4737-bfb3-f120622d02cf",
          "index": 1
        },
        {
          "part": "9b07f2bc-1873-471e-984d-42170e26a85a",
          "index": 1
        }
      ]
    },
    {
      "id": "95891be5-ad16-436b-bed5-fb59e5bdc1c2",
      "nodes": [
        {
          "part": "1437998b-2464-496f-9055-e09e4936eb1e",
          "index": 1
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 10
        },
        {
          "part": "33d70e74-8551-4b61-8518-8b1812348598",
          "index": 0
        }
      ]
    },
    {
      "id": "112bbf63-be6a-46a8-88dd-a79195d8e8bc",
      "nodes": [
        {
          "part": "d8e23494-bce3-4ce9-b580-efa7a8b0b952",
          "index": 0
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 8
        },
        {
          "part": "83b4d6ad-e103-4c32-8ad8-035d6dc3bb7e",
          "index": 0
        }
      ]
    },
    {
      "id": "d3489504-0a42-4692-9f4e-3da401c1143f",
      "nodes": [
        {
          "part": "d8e23494-bce3-4ce9-b580-efa7a8b0b952",
          "index": 1
        },
        {
          "part": "e5a8c4c5-bc4b-4741-976d-e05e07239a1c",
          "index": 1
        },
        {
          "part": "54da62bb-c254-4d7e-a632-566028397428",
          "index": 1
        }
      ]
    },
    {
      "id": "ecf99121-86c0-44df-9881-9effc5ad2711",
      "nodes": [
        {
          "part": "d8e23494-bce3-4ce9-b580-efa7a8b0b952",
          "index": 2
        },
        {
          "part": "726ecf75-3fd7-481d-b0e8-42e53f5b6af5",
          "index": 1
        },
        {
          "part": "58c66bf1-c7b4-4bbf-9590-5be56bed6634",
          "index": 1
        }
      ]
    },
    {
      "id": "566baa7e-d5d5-4f04-9a37-81b6ca25e9d5",
      "nodes": [
        {
          "part": "d8e23494-bce3-4ce9-b580-efa7a8b0b952",
          "index": 3
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 5
        },
        {
          "part": "83b4d6ad-e103-4c32-8ad8-035d6dc3bb7e",
          "index": 1
        }
      ]
    },
    {
      "id": "4282d2fc-6c3d-41e3-b022-189fb6150a1e",
      "nodes": [
        {
          "part": "dbe71264-65ee-4802-beee-9ece92b3693a",
          "index": 0
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 6
        },
        {
          "part": "5bc03c15-c831-4506-b22d-7cfae95eaf07",
          "index": 3
        }
      ]
    },
    {
      "id": "de16213d-5d49-4040-8494-97455092a52c",
      "nodes": [
        {
          "part": "dbe71264-65ee-4802-beee-9ece92b3693a",
          "index": 1
        },
        {
          "part": "7cf607c2-ffb1-4b58-940e-27667a47ae14",
          "index": 0
        }
      ]
    },
    {
      "id": "550b445b-4733-4714-b4cd-97ed8e2e8ba9",
      "nodes": [
        {
          "part": "79068ed9-bd5d-4812-916b-864b84a64b6c",
          "index": 0
        },
        {
          "part": "58645ab6-bca3-42be-80ab-5935739f1947",
          "index": 7
        },
        {
          "part": "5bc03c15-c831-4506-b22d-7cfae95eaf07",
          "index": 0
        }
      ]
    },
    {
      "id": "2f5677ab-57ec-4672-a6d0-01aee14b21f8",
      "nodes": [
        {
          "part": "79068ed9-bd5d-4812-916b-864b84a64b6c",
          "index": 1
        },
        {
          "part": "94b74bbd-6d5c-4729-9b86-7ea17b54b14e",
          "index": 0
        }
      ]
    },
    {
      "id": "1edf8e01-d0e9-4447-a576-79672dba7bbf",
      "nodes": [
        {
          "part": "327d1b32-8243-4efe-8b47-e2add862a3ab",
          "index": 0
        },
        {
          "part": "42355c2f-71f7-47ab-b474-80313edf49f4",
          "index": 0
        },
        {
          "part": "0e6ba2f4-3488-4cc4-a658-db451edb0e10",
          "index": 0
        }
      ]
    }
  ],
  "measurements": [],
  "links": [
    {
      "id": "4ec50dd6-f0f8-4142-9b45-f57b88ff8f11",
      "a": {
        "kind": "object",
        "id": "4fb31a96-de13-463b-881f-af55484d4a90",
        "node": "Ухо аморта"
      },
      "b": {
        "kind": "object",
        "id": "4a08edda-a41f-45d5-b097-bb31b2421fac",
        "node": "Нижн. ухо"
      }
    },
    {
      "id": "a9d17b3c-3b98-4c78-b5a3-e5ee1daf2559",
      "a": {
        "kind": "object",
        "id": "4fb31a96-de13-463b-881f-af55484d4a90",
        "node": "Ступица 4×110"
      },
      "b": {
        "kind": "object",
        "id": "5a5d7d4c-362a-4e61-b99f-830967764d93",
        "node": "Ступица"
      }
    },
    {
      "id": "b4b2ecbf-2352-49e4-a971-d177733fb1a5",
      "a": {
        "kind": "object",
        "id": "4fb31a96-de13-463b-881f-af55484d4a90",
        "node": "Ось кулака"
      },
      "b": {
        "kind": "object",
        "id": "70629252-b223-4294-9167-4905fd39027f",
        "node": "Ось диска"
      }
    },
    {
      "id": "9c780831-a537-40c9-a634-1cbac2384dc8",
      "a": {
        "kind": "object",
        "id": "6db4e225-ec6a-475b-a591-13913fd4dbee",
        "node": "Ухо аморта"
      },
      "b": {
        "kind": "object",
        "id": "f10593de-2f71-415b-a312-58c66773c888",
        "node": "Нижн. ухо"
      }
    },
    {
      "id": "cf035675-982f-49f3-a533-e5138515f9ef",
      "a": {
        "kind": "object",
        "id": "6db4e225-ec6a-475b-a591-13913fd4dbee",
        "node": "Ступица 4×110"
      },
      "b": {
        "kind": "object",
        "id": "4a54a864-08c3-4fb7-a3b7-95f1660b7fcb",
        "node": "Ступица"
      }
    },
    {
      "id": "b30b74cf-d18b-4afd-926f-2368ab0bcf58",
      "a": {
        "kind": "object",
        "id": "6db4e225-ec6a-475b-a591-13913fd4dbee",
        "node": "Ось кулака"
      },
      "b": {
        "kind": "object",
        "id": "fb552a09-efd3-4053-9254-26f1baa0a885",
        "node": "Ось диска"
      }
    },
    {
      "id": "711e4dd8-2619-47d0-8925-757c1399bedb",
      "a": {
        "kind": "object",
        "id": "ec9bb3b3-3b30-4aa8-8b99-b68c865b2d47",
        "node": "Ось болта"
      },
      "b": {
        "kind": "object",
        "id": "4a08edda-a41f-45d5-b097-bb31b2421fac",
        "node": "Верх. ухо"
      }
    },
    {
      "id": "4d692276-4cae-4007-b64f-0a9a4e5fe5eb",
      "a": {
        "kind": "object",
        "id": "58e21757-6b4a-45f9-ad78-80164667e228",
        "node": "Ось болта"
      },
      "b": {
        "kind": "object",
        "id": "f10593de-2f71-415b-a312-58c66773c888",
        "node": "Верх. ухо"
      }
    },
    {
      "id": "c1559332-b77c-42e1-980c-b9c143c4a90d",
      "a": {
        "kind": "object",
        "id": "5a5d7d4c-362a-4e61-b99f-830967764d93",
        "node": "Ступица"
      },
      "b": {
        "kind": "object",
        "id": "70629252-b223-4294-9167-4905fd39027f",
        "node": "Ось диска"
      }
    },
    {
      "id": "f4550e25-55a2-4bca-992f-1564492a56d4",
      "a": {
        "kind": "object",
        "id": "4a54a864-08c3-4fb7-a3b7-95f1660b7fcb",
        "node": "Ступица"
      },
      "b": {
        "kind": "object",
        "id": "fb552a09-efd3-4053-9254-26f1baa0a885",
        "node": "Ось диска"
      }
    },
    {
      "id": "7832cbb4-78c2-44ad-a33e-aea03c23c65b",
      "a": {
        "kind": "object",
        "id": "1f2f080c-4340-494c-8866-67fa1cea1058",
        "node": "Ухо аморта"
      },
      "b": {
        "kind": "object",
        "id": "a24f29bb-d8c3-4f03-bf15-4333c4f41e4f",
        "node": "Нижн. ухо"
      }
    },
    {
      "id": "68fafe50-6742-4445-a907-24932fc59fe2",
      "a": {
        "kind": "object",
        "id": "1f2f080c-4340-494c-8866-67fa1cea1058",
        "node": "Ось кулака"
      },
      "b": {
        "kind": "object",
        "id": "545a0530-4bef-46c2-919b-3dffcdb8e1d2",
        "node": "Ступица"
      }
    },
    {
      "id": "37a5e7c4-bd1f-4656-9e30-7502349ba340",
      "a": {
        "kind": "object",
        "id": "1f2f080c-4340-494c-8866-67fa1cea1058",
        "node": "Ось кулака"
      },
      "b": {
        "kind": "object",
        "id": "0a7e4a12-b54d-4f73-a49a-94161910288a",
        "node": "Ось диска"
      }
    },
    {
      "id": "e760d5fb-5530-4cdc-8f93-5c2e4d24e34c",
      "a": {
        "kind": "object",
        "id": "63a1be40-5c3d-40b4-be8f-841f66a05878",
        "node": "Ухо аморта"
      },
      "b": {
        "kind": "object",
        "id": "e576515b-5e8a-472a-9aa8-607f4babef79",
        "node": "Нижн. ухо"
      }
    },
    {
      "id": "7ecf5e03-d065-4629-a9e9-bac9f2e4681a",
      "a": {
        "kind": "object",
        "id": "63a1be40-5c3d-40b4-be8f-841f66a05878",
        "node": "Ось кулака"
      },
      "b": {
        "kind": "object",
        "id": "e4ee921d-47e3-4d4c-acaf-809e6da67c24",
        "node": "Ступица"
      }
    },
    {
      "id": "2b374dcf-c4ef-49f4-9492-6e4ba81c32f4",
      "a": {
        "kind": "object",
        "id": "63a1be40-5c3d-40b4-be8f-841f66a05878",
        "node": "Ось кулака"
      },
      "b": {
        "kind": "object",
        "id": "e5b5e635-495a-4de1-9b97-6374820a796b",
        "node": "Ось диска"
      }
    },
    {
      "id": "af909da8-c42d-42d6-bf6e-a11e10529b8a",
      "a": {
        "kind": "object",
        "id": "8bc81330-5c39-4769-8602-16ed573b8668",
        "node": "Ось болта"
      },
      "b": {
        "kind": "object",
        "id": "a24f29bb-d8c3-4f03-bf15-4333c4f41e4f",
        "node": "Верх. ухо"
      }
    },
    {
      "id": "66d2fc7e-e5fc-450d-a60f-ae7eb3ffcf93",
      "a": {
        "kind": "object",
        "id": "cb21d117-d647-4ac5-8c1e-1f2023a291c6",
        "node": "Ось болта"
      },
      "b": {
        "kind": "object",
        "id": "e576515b-5e8a-472a-9aa8-607f4babef79",
        "node": "Верх. ухо"
      }
    },
    {
      "id": "a4f6576f-e22d-454a-8469-9a1a811ef0b1",
      "a": {
        "kind": "object",
        "id": "545a0530-4bef-46c2-919b-3dffcdb8e1d2",
        "node": "Ступица"
      },
      "b": {
        "kind": "object",
        "id": "0a7e4a12-b54d-4f73-a49a-94161910288a",
        "node": "Ось диска"
      }
    },
    {
      "id": "22ffdf24-3277-4efb-a1da-7dca300c06c6",
      "a": {
        "kind": "object",
        "id": "e4ee921d-47e3-4d4c-acaf-809e6da67c24",
        "node": "Ступица"
      },
      "b": {
        "kind": "object",
        "id": "e5b5e635-495a-4de1-9b97-6374820a796b",
        "node": "Ось диска"
      }
    },
    {
      "id": "16b18bc9-68fc-4352-adb7-58b9be7961ab",
      "a": {
        "kind": "part",
        "id": "327d1b32-8243-4efe-8b47-e2add862a3ab",
        "node": 0
      },
      "b": {
        "kind": "object",
        "id": "cc8f889a-e5d3-4ace-bf19-4321c65ec88d",
        "node": "Выход ГТЦ"
      }
    },
    {
      "id": "8cb8d5e8-4196-40af-b146-cf6024f134e8",
      "a": {
        "kind": "part",
        "id": "327d1b32-8243-4efe-8b47-e2add862a3ab",
        "node": 2
      },
      "b": {
        "kind": "object",
        "id": "70629252-b223-4294-9167-4905fd39027f",
        "node": "Штуцер суппорта"
      }
    },
    {
      "id": "6e990c8a-9eb5-46c2-bc9b-dc71d2c8bc63",
      "a": {
        "kind": "part",
        "id": "42355c2f-71f7-47ab-b474-80313edf49f4",
        "node": 0
      },
      "b": {
        "kind": "object",
        "id": "cc8f889a-e5d3-4ace-bf19-4321c65ec88d",
        "node": "Выход ГТЦ"
      }
    },
    {
      "id": "1afe0800-af5a-4cbd-ae9a-6914a54595cd",
      "a": {
        "kind": "part",
        "id": "42355c2f-71f7-47ab-b474-80313edf49f4",
        "node": 2
      },
      "b": {
        "kind": "object",
        "id": "fb552a09-efd3-4053-9254-26f1baa0a885",
        "node": "Штуцер суппорта"
      }
    },
    {
      "id": "969ba9c6-cfde-4503-b0b7-708ff9b7bf8b",
      "a": {
        "kind": "part",
        "id": "0e6ba2f4-3488-4cc4-a658-db451edb0e10",
        "node": 0
      },
      "b": {
        "kind": "object",
        "id": "cc8f889a-e5d3-4ace-bf19-4321c65ec88d",
        "node": "Выход ГТЦ"
      }
    },
    {
      "id": "b880fc2f-29b4-492c-bb4b-37f4159f845e",
      "a": {
        "kind": "part",
        "id": "0e6ba2f4-3488-4cc4-a658-db451edb0e10",
        "node": 3
      },
      "b": {
        "kind": "object",
        "id": "e5b5e635-495a-4de1-9b97-6374820a796b",
        "node": "Штуцер суппорта"
      }
    },
    {
      "id": "5a2c796a-e919-421a-9329-eb96ab33da48",
      "a": {
        "kind": "object",
        "id": "4fb31a96-de13-463b-881f-af55484d4a90",
        "node": "Крепление верх"
      },
      "b": {
        "kind": "part",
        "id": "ba2b4192-1576-4163-ad32-3818efec0826",
        "node": "mid"
      }
    },
    {
      "id": "bb33e003-c973-4474-b89b-c03aab480e00",
      "a": {
        "kind": "object",
        "id": "6db4e225-ec6a-475b-a591-13913fd4dbee",
        "node": "Крепление верх"
      },
      "b": {
        "kind": "part",
        "id": "08bb953d-da30-4655-89f5-6024573129a3",
        "node": "mid"
      }
    },
    {
      "id": "c809e91f-40d3-4997-bfcf-1d1d2b8f4444",
      "a": {
        "kind": "object",
        "id": "1f2f080c-4340-494c-8866-67fa1cea1058",
        "node": "Крепление верх"
      },
      "b": {
        "kind": "part",
        "id": "7cf607c2-ffb1-4b58-940e-27667a47ae14",
        "node": "mid"
      }
    },
    {
      "id": "cf06ecf3-7778-4377-9851-65ad85a21ec7",
      "a": {
        "kind": "object",
        "id": "63a1be40-5c3d-40b4-be8f-841f66a05878",
        "node": "Крепление верх"
      },
      "b": {
        "kind": "part",
        "id": "94b74bbd-6d5c-4729-9b86-7ea17b54b14e",
        "node": "mid"
      }
    }
  ],
  "parts": [
    {
      "round": true,
      "w": 38,
      "h": 38,
      "t": 2.5,
      "color": "#f2543e",
      "id": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
      "name": "Главная дуга каркаса",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -880,
          175,
          510
        ],
        [
          -520,
          250,
          620
        ],
        [
          -120,
          290,
          1130
        ],
        [
          440,
          290,
          1130
        ],
        [
          520,
          330,
          640
        ],
        [
          520,
          330,
          200
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -98.46415301631369,
            -14.89918104852115,
            -80.32601956594011
          ],
          "out": [
            98.46415301631369,
            14.89918104852115,
            80.32601956594011
          ]
        },
        {
          "in": [
            -164.73678007672774,
            -6.86403250319699,
            -87.51641441576162
          ],
          "out": [
            164.73678007672774,
            6.86403250319699,
            87.51641441576162
          ]
        },
        {
          "in": [
            -131.66840125808963,
            -8.229275078630602,
            100.80861971322487
          ],
          "out": [
            131.66840125808963,
            8.229275078630602,
            -100.80861971322487
          ]
        },
        {
          "in": [
            -12.55854025507841,
            -6.279270127539205,
            145.99303046528652
          ],
          "out": [
            12.55854025507841,
            6.279270127539205,
            -145.99303046528652
          ]
        },
        {}
      ],
      "mirror": {
        "peer": "874d6f7d-9c27-4271-8fde-9403e14db70a",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 38,
      "h": 38,
      "t": 2.5,
      "color": "#f2543e",
      "id": "874d6f7d-9c27-4271-8fde-9403e14db70a",
      "name": "Главная дуга каркаса (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -880,
          -175,
          510
        ],
        [
          -520,
          -250,
          620
        ],
        [
          -120,
          -290,
          1130
        ],
        [
          440,
          -290,
          1130
        ],
        [
          520,
          -330,
          640
        ],
        [
          520,
          -330,
          200
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -98.46415301631369,
            14.89918104852115,
            -80.32601956594011
          ],
          "out": [
            98.46415301631369,
            -14.89918104852115,
            80.32601956594011
          ]
        },
        {
          "in": [
            -164.73678007672774,
            6.86403250319699,
            -87.51641441576162
          ],
          "out": [
            164.73678007672774,
            -6.86403250319699,
            87.51641441576162
          ]
        },
        {
          "in": [
            -131.66840125808963,
            8.229275078630602,
            100.80861971322487
          ],
          "out": [
            131.66840125808963,
            -8.229275078630602,
            -100.80861971322487
          ]
        },
        {
          "in": [
            -12.55854025507841,
            6.279270127539205,
            145.99303046528652
          ],
          "out": [
            12.55854025507841,
            -6.279270127539205,
            -145.99303046528652
          ]
        },
        {}
      ],
      "mirror": {
        "peer": "0a122e55-cca8-4f28-bf3a-3fa8db922281",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "3d72d817-a4b4-4144-9fae-c7896274d8b3",
      "name": "Носовая стойка передняя",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -1010,
          175,
          200
        ],
        [
          -1010,
          175,
          325
        ]
      ],
      "mirror": {
        "peer": "98900020-d3df-4437-8a82-389e1ad70ea7",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "98900020-d3df-4437-8a82-389e1ad70ea7",
      "name": "Носовая стойка передняя (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -1010,
          -175,
          200
        ],
        [
          -1010,
          -175,
          325
        ]
      ],
      "mirror": {
        "peer": "3d72d817-a4b4-4144-9fae-c7896274d8b3",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "ba2b4192-1576-4163-ad32-3818efec0826",
      "name": "Опора верхнего переднего рычага",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -1010,
          175,
          325
        ],
        [
          -760.65,
          175,
          325
        ]
      ],
      "mirror": {
        "peer": "08bb953d-da30-4655-89f5-6024573129a3",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "08bb953d-da30-4655-89f5-6024573129a3",
      "name": "Опора верхнего переднего рычага (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -1010,
          -175,
          325
        ],
        [
          -760.65,
          -175,
          325
        ]
      ],
      "mirror": {
        "peer": "ba2b4192-1576-4163-ad32-3818efec0826",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "02879b36-dd34-4dad-8da6-f35307b905a4",
      "name": "Стойка передней башни аморта",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -680,
          175,
          200
        ],
        [
          -880,
          175,
          510
        ]
      ],
      "mirror": {
        "peer": "4dd8c300-c279-4793-a0f7-100b6fb9f77d",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "4dd8c300-c279-4793-a0f7-100b6fb9f77d",
      "name": "Стойка передней башни аморта (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -680,
          -175,
          200
        ],
        [
          -880,
          -175,
          510
        ]
      ],
      "mirror": {
        "peer": "02879b36-dd34-4dad-8da6-f35307b905a4",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "f2e235e0-d32d-4940-b674-c3aee6fa6fe7",
      "name": "Носовая верхняя поперечина",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -1010,
          -175,
          325
        ],
        [
          -1010,
          175,
          325
        ]
      ]
    },
    {
      "round": true,
      "w": 38,
      "h": 38,
      "t": 2.5,
      "color": "#f2543e",
      "id": "0165585d-229d-4869-882d-f2e557f22e3a",
      "name": "Перемычка передних башен",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -880,
          -175,
          510
        ],
        [
          -880,
          175,
          510
        ]
      ]
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "f5455b9a-41a0-4875-b6b1-8287f27f7f17",
      "name": "Поперечина торпедо",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -520,
          -250,
          620
        ],
        [
          -520,
          250,
          620
        ]
      ]
    },
    {
      "round": true,
      "w": 38,
      "h": 38,
      "t": 2.5,
      "color": "#f2543e",
      "id": "b550ec95-705a-47d6-a41a-443c17687ee6",
      "name": "Передняя поперечина крыши",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -120,
          -290,
          1130
        ],
        [
          -120,
          290,
          1130
        ]
      ]
    },
    {
      "round": true,
      "w": 38,
      "h": 38,
      "t": 2.5,
      "color": "#f2543e",
      "id": "5181be5d-108e-41e5-9af1-9fd4761a052f",
      "name": "Задняя поперечина крыши",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          440,
          -290,
          1130
        ],
        [
          440,
          290,
          1130
        ]
      ]
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "74eb1cc1-046d-4e01-afc4-1dce4e8cd216",
      "name": "V-раскос крыши",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -120,
          290,
          1130
        ],
        [
          440,
          0,
          1130
        ]
      ],
      "mirror": {
        "peer": "82f8d4a6-2991-4296-943c-8568d6c5b1f4",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "82f8d4a6-2991-4296-943c-8568d6c5b1f4",
      "name": "V-раскос крыши (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -120,
          -290,
          1130
        ],
        [
          440,
          0,
          1130
        ]
      ],
      "mirror": {
        "peer": "74eb1cc1-046d-4e01-afc4-1dce4e8cd216",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "e7197b50-f937-48d6-80dd-4a615a4815d3",
      "name": "Поперечина ремней безопасности",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          520,
          -330,
          640
        ],
        [
          520,
          330,
          640
        ]
      ]
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "11adc1e1-4ee6-47e8-8382-2f3566f7052d",
      "name": "Диагональ дуги безопасности",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          520,
          -330,
          640
        ],
        [
          440,
          290,
          1130
        ]
      ]
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "e43837ce-33da-49e9-8e9f-7e208d8b9521",
      "name": "Передняя стойка порога",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -520,
          250,
          620
        ],
        [
          -520,
          250,
          360
        ]
      ],
      "mirror": {
        "peer": "57279aa5-0dfd-4a67-a406-fc4697b29230",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "57279aa5-0dfd-4a67-a406-fc4697b29230",
      "name": "Передняя стойка порога (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -520,
          -250,
          620
        ],
        [
          -520,
          -250,
          360
        ]
      ],
      "mirror": {
        "peer": "e43837ce-33da-49e9-8e9f-7e208d8b9521",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "45b1ea4e-7bc5-474d-ba77-b0bc59f9bf16",
      "name": "Раскос передней стойки",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -520,
          250,
          360
        ],
        [
          -680,
          175,
          200
        ]
      ],
      "mirror": {
        "peer": "66bf3511-5991-42e7-97d1-4de96e7cca82",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "66bf3511-5991-42e7-97d1-4de96e7cca82",
      "name": "Раскос передней стойки (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -520,
          -250,
          360
        ],
        [
          -680,
          -175,
          200
        ]
      ],
      "mirror": {
        "peer": "45b1ea4e-7bc5-474d-ba77-b0bc59f9bf16",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "23b937bc-0588-4b2d-8876-1d9baa702cbb",
      "name": "Средняя стойка порога",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -160,
          360,
          360
        ],
        [
          -160,
          360,
          200
        ]
      ],
      "mirror": {
        "peer": "1437998b-2464-496f-9055-e09e4936eb1e",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "1437998b-2464-496f-9055-e09e4936eb1e",
      "name": "Средняя стойка порога (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          -160,
          -360,
          360
        ],
        [
          -160,
          -360,
          200
        ]
      ],
      "mirror": {
        "peer": "23b937bc-0588-4b2d-8876-1d9baa702cbb",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "27731954-f34f-4644-ab7d-1094a9983588",
      "name": "Боковая защита двери",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          520,
          330,
          640
        ],
        [
          -160,
          360,
          360
        ]
      ],
      "mirror": {
        "peer": "30ebe9ab-fd14-4737-bfb3-f120622d02cf",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "30ebe9ab-fd14-4737-bfb3-f120622d02cf",
      "name": "Боковая защита двери (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          520,
          -330,
          640
        ],
        [
          -160,
          -360,
          360
        ]
      ],
      "mirror": {
        "peer": "27731954-f34f-4644-ab7d-1094a9983588",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "d8e23494-bce3-4ce9-b580-efa7a8b0b952",
      "name": "Задняя башня подвески (арка)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          740,
          -195,
          200
        ],
        [
          940,
          -195,
          580
        ],
        [
          940,
          195,
          580
        ],
        [
          740,
          195,
          200
        ]
      ],
      "knots": [
        {},
        {},
        {},
        {}
      ]
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "dbe71264-65ee-4802-beee-9ece92b3693a",
      "name": "Задняя угловая стойка",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          1080,
          195,
          200
        ],
        [
          1080,
          195,
          340
        ]
      ],
      "mirror": {
        "peer": "79068ed9-bd5d-4812-916b-864b84a64b6c",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "79068ed9-bd5d-4812-916b-864b84a64b6c",
      "name": "Задняя угловая стойка (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          1080,
          -195,
          200
        ],
        [
          1080,
          -195,
          340
        ]
      ],
      "mirror": {
        "peer": "dbe71264-65ee-4802-beee-9ece92b3693a",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "7cf607c2-ffb1-4b58-940e-27667a47ae14",
      "name": "Опора верхнего заднего рычага",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          1080,
          195,
          340
        ],
        [
          813.68,
          195,
          340
        ]
      ],
      "mirror": {
        "peer": "94b74bbd-6d5c-4729-9b86-7ea17b54b14e",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "94b74bbd-6d5c-4729-9b86-7ea17b54b14e",
      "name": "Опора верхнего заднего рычага (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          1080,
          -195,
          340
        ],
        [
          813.68,
          -195,
          340
        ]
      ],
      "mirror": {
        "peer": "7cf607c2-ffb1-4b58-940e-27667a47ae14",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "726ecf75-3fd7-481d-b0e8-42e53f5b6af5",
      "name": "Верхний задний подкос крыши",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          440,
          290,
          1130
        ],
        [
          940,
          195,
          580
        ]
      ],
      "mirror": {
        "peer": "e5a8c4c5-bc4b-4741-976d-e05e07239a1c",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#f2543e",
      "id": "e5a8c4c5-bc4b-4741-976d-e05e07239a1c",
      "name": "Верхний задний подкос крыши (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          440,
          -290,
          1130
        ],
        [
          940,
          -195,
          580
        ]
      ],
      "mirror": {
        "peer": "726ecf75-3fd7-481d-b0e8-42e53f5b6af5",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "58c66bf1-c7b4-4bbf-9590-5be56bed6634",
      "name": "Средний задний раскос",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          520,
          330,
          640
        ],
        [
          940,
          195,
          580
        ]
      ],
      "mirror": {
        "peer": "54da62bb-c254-4d7e-a632-566028397428",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 2,
      "color": "#f2543e",
      "id": "54da62bb-c254-4d7e-a632-566028397428",
      "name": "Средний задний раскос (симм.)",
      "group": "f860ac43-f03e-48a2-962e-c3dfeef55d91",
      "pts": [
        [
          520,
          -330,
          640
        ],
        [
          940,
          -195,
          580
        ]
      ],
      "mirror": {
        "peer": "58c66bf1-c7b4-4bbf-9590-5be56bed6634",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "58645ab6-bca3-42be-80ab-5935739f1947",
      "name": "Рама основания (замкнутая)",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -1010,
          -175,
          200
        ],
        [
          -1010,
          175,
          200
        ],
        [
          -680,
          175,
          200
        ],
        [
          -160,
          360,
          200
        ],
        [
          520,
          330,
          200
        ],
        [
          740,
          195,
          200
        ],
        [
          1080,
          195,
          200
        ],
        [
          1080,
          -195,
          200
        ],
        [
          740,
          -195,
          200
        ],
        [
          520,
          -330,
          200
        ],
        [
          -160,
          -360,
          200
        ],
        [
          -680,
          -175,
          200
        ]
      ],
      "knots": [
        {},
        {},
        {},
        {},
        {},
        {},
        {},
        {},
        {},
        {},
        {},
        {}
      ],
      "closed": true
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "ff846883-82ef-429e-88a8-50f8601a7590",
      "name": "Боковой порог (развёрнутый 40×25)",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -520,
          250,
          360
        ],
        [
          -160,
          360,
          360
        ],
        [
          520,
          330,
          360
        ]
      ],
      "knots": [
        {},
        {},
        {}
      ],
      "up": [
        0.1461092677995101,
        -0.4781757855256694,
        0.8660254037844387
      ],
      "mirror": {
        "peer": "9b07f2bc-1873-471e-984d-42170e26a85a",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "9b07f2bc-1873-471e-984d-42170e26a85a",
      "name": "Боковой порог (развёрнутый 40×25) (симм.)",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -520,
          -250,
          360
        ],
        [
          -160,
          -360,
          360
        ],
        [
          520,
          -330,
          360
        ]
      ],
      "knots": [
        {},
        {},
        {}
      ],
      "up": [
        0.1461092677995101,
        0.4781757855256694,
        0.8660254037844387
      ],
      "mirror": {
        "peer": "ff846883-82ef-429e-88a8-50f8601a7590",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "d3b9869e-9b04-43c0-9556-9bf5406b01fa",
      "name": "Поперечина передней оси",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -680,
          -175,
          200
        ],
        [
          -680,
          175,
          200
        ]
      ]
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "33d70e74-8551-4b61-8518-8b1812348598",
      "name": "Поперечина кокпита передняя",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -160,
          -360,
          200
        ],
        [
          -160,
          360,
          200
        ]
      ]
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "35047fa0-3a91-45a6-bfcd-368b9e38036c",
      "name": "Поперечина кокпита задняя",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          520,
          -330,
          200
        ],
        [
          520,
          330,
          200
        ]
      ]
    },
    {
      "round": false,
      "w": 40,
      "h": 25,
      "t": 2,
      "color": "#57627a",
      "id": "83b4d6ad-e103-4c32-8ad8-035d6dc3bb7e",
      "name": "Поперечина моторного отсека",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          740,
          -195,
          200
        ],
        [
          740,
          195,
          200
        ]
      ]
    },
    {
      "round": false,
      "w": 30,
      "h": 30,
      "t": 2,
      "color": "#57627a",
      "id": "a15d9b12-6c8e-4e16-a553-eb745bb48b05",
      "name": "Салазка сиденья",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -160,
          115,
          200
        ],
        [
          520,
          115,
          200
        ]
      ],
      "mirror": {
        "peer": "8287d971-d505-475a-b0a9-b3a16a448009",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": false,
      "w": 30,
      "h": 30,
      "t": 2,
      "color": "#57627a",
      "id": "8287d971-d505-475a-b0a9-b3a16a448009",
      "name": "Салазка сиденья (симм.)",
      "group": "2ea690b3-ad09-4e59-bfb6-1305ad9c0453",
      "pts": [
        [
          -160,
          -115,
          200
        ],
        [
          520,
          -115,
          200
        ]
      ],
      "mirror": {
        "peer": "a15d9b12-6c8e-4e16-a553-eb745bb48b05",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#57627a",
      "id": "54badbc2-840b-4eee-b1e2-77848fc0b3b9",
      "name": "Передний силовой бампер",
      "group": "acd3dfe8-032e-4546-ab57-743f59347027",
      "pts": [
        [
          -1010,
          -175,
          200
        ],
        [
          -1140,
          -155,
          330
        ],
        [
          -1140,
          155,
          330
        ],
        [
          -1010,
          175,
          200
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            21.21402928588524,
            -53.85099741801638,
            -21.21402928588524
          ],
          "out": [
            -21.21402928588524,
            53.85099741801638,
            21.21402928588524
          ]
        },
        {
          "in": [
            -21.21402928588524,
            -53.85099741801638,
            21.21402928588524
          ],
          "out": [
            21.21402928588524,
            53.85099741801638,
            -21.21402928588524
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 32,
      "h": 32,
      "t": 2,
      "color": "#57627a",
      "id": "5bc03c15-c831-4506-b22d-7cfae95eaf07",
      "name": "Задний силовой бампер",
      "group": "acd3dfe8-032e-4546-ab57-743f59347027",
      "pts": [
        [
          1080,
          -195,
          200
        ],
        [
          1170,
          -165,
          350
        ],
        [
          1170,
          165,
          350
        ],
        [
          1080,
          195,
          200
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -13.302867816182776,
            -53.2114712647311,
            -22.171446360304625
          ],
          "out": [
            13.302867816182776,
            53.2114712647311,
            22.171446360304625
          ]
        },
        {
          "in": [
            13.302867816182776,
            -53.2114712647311,
            22.171446360304625
          ],
          "out": [
            -13.302867816182776,
            53.2114712647311,
            -22.171446360304625
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 10,
      "h": 10,
      "t": 1.5,
      "color": "#c7d0de",
      "id": "327d1b32-8243-4efe-8b47-e2add862a3ab",
      "name": "Передний тормозной шланг",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "brake_hose",
      "pts": [
        [
          -850.5,
          0,
          264
        ],
        [
          -880,
          190,
          260
        ],
        [
          -955.1300955010706,
          422,
          331.4300955010707
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            15.241014931913828,
            -61.48860708668866,
            -9.820692221902403
          ],
          "out": [
            -15.241014931913828,
            61.48860708668866,
            9.820692221902403
          ]
        },
        {}
      ],
      "mirror": {
        "peer": "42355c2f-71f7-47ab-b474-80313edf49f4",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 10,
      "h": 10,
      "t": 1.5,
      "color": "#c7d0de",
      "id": "42355c2f-71f7-47ab-b474-80313edf49f4",
      "name": "Передний тормозной шланг (симм.)",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "brake_hose",
      "pts": [
        [
          -850.5,
          0,
          264
        ],
        [
          -880,
          -190,
          260
        ],
        [
          -955.1300955010706,
          -422,
          331.4300955010707
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            15.241014931913828,
            61.48860708668866,
            -9.820692221902403
          ],
          "out": [
            -15.241014931913828,
            -61.48860708668866,
            9.820692221902403
          ]
        },
        {}
      ],
      "mirror": {
        "peer": "327d1b32-8243-4efe-8b47-e2add862a3ab",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 10,
      "h": 10,
      "t": 1.5,
      "color": "#c7d0de",
      "id": "0e6ba2f4-3488-4cc4-a658-db451edb0e10",
      "name": "Задний тормозной шланг",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "brake_hose",
      "pts": [
        [
          -850.5,
          0,
          264
        ],
        [
          -400,
          -330,
          225
        ],
        [
          520,
          -300,
          225
        ],
        [
          1020.6101730552664,
          -445,
          345.91017305526645
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -182.21211877648517,
            39.8859070652649,
            5.185167918484438
          ],
          "out": [
            182.21211877648517,
            -39.8859070652649,
            -5.185167918484438
          ]
        },
        {
          "in": [
            -177.12108418676834,
            14.338254738475545,
            -15.07386954679733
          ],
          "out": [
            177.12108418676834,
            -14.338254738475545,
            15.07386954679733
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 14,
      "h": 14,
      "t": 1.5,
      "color": "#57627a",
      "id": "db11b520-1971-4adb-a9a6-ae2f14d3940a",
      "name": "Жгут проводки к люстре",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "harness",
      "pts": [
        [
          487.1,
          -195,
          398
        ],
        [
          200,
          -310,
          230
        ],
        [
          -490,
          -245,
          620
        ],
        [
          -150,
          -280,
          1110
        ],
        [
          -84.2,
          0,
          1205
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            114.26194356036514,
            5.846993325164524,
            -25.960650363730487
          ],
          "out": [
            -114.26194356036514,
            -5.846993325164524,
            25.960650363730487
          ]
        },
        {
          "in": [
            73.56063561579788,
            -6.305197338496961,
            -184.9524552625775
          ],
          "out": [
            -73.56063561579788,
            6.305197338496961,
            184.9524552625775
          ]
        },
        {
          "in": [
            -54.41799323590999,
            -32.854628740261084,
            -78.44880740021524
          ],
          "out": [
            54.41799323590999,
            32.854628740261084,
            78.44880740021524
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 28,
      "h": 28,
      "t": 1.5,
      "color": "#78b9fa",
      "id": "6d1b5f64-6098-44c1-b926-595d2231b9b5",
      "name": "Патрубок охлаждения радиатора",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "coolant_hose",
      "pts": [
        [
          540,
          120,
          880
        ],
        [
          640,
          130,
          620
        ],
        [
          690,
          80,
          440
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -20.724143505194277,
            5.526438268051807,
            60.79082094856988
          ],
          "out": [
            20.724143505194277,
            -5.526438268051807,
            -60.79082094856988
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 12,
      "h": 12,
      "t": 1.5,
      "color": "#ffbe18",
      "id": "8d03515a-b257-475c-818b-eeeecec59b19",
      "name": "Топливный шланг",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "fuel_hose",
      "pts": [
        [
          610,
          0,
          642.5
        ],
        [
          640,
          -70,
          540
        ],
        [
          690,
          -100,
          440
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -12.883727851662842,
            16.10465981457855,
            32.61193612452157
          ],
          "out": [
            12.883727851662842,
            -16.10465981457855,
            -32.61193612452157
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 7,
      "h": 7,
      "t": 1.5,
      "color": "#44d0a6",
      "id": "4432e5a2-afc1-423f-a77b-b62527f764c1",
      "name": "Трос газа и сцепления",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "cable",
      "pts": [
        [
          -580,
          60,
          250
        ],
        [
          -120,
          160,
          215
        ],
        [
          520,
          160,
          220
        ],
        [
          690,
          -110,
          400
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            -156.6438472834044,
            -14.240349753036764,
            4.272104925911028
          ],
          "out": [
            156.6438472834044,
            14.240349753036764,
            -4.272104925911028
          ]
        },
        {
          "in": [
            -113.21754365683172,
            37.739181218943905,
            -25.858327872239343
          ],
          "out": [
            113.21754365683172,
            -37.739181218943905,
            25.858327872239343
          ]
        },
        {}
      ]
    },
    {
      "round": true,
      "w": 5,
      "h": 5,
      "t": 1.25,
      "color": "#f2543e",
      "id": "5f9864ba-75e3-4834-bd03-7b467e754d53",
      "name": "Провод передних фар",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "wire",
      "pts": [
        [
          -520,
          240,
          580
        ],
        [
          -850,
          175,
          360
        ],
        [
          -1104.2,
          95,
          402
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            83.69583668383875,
            20.773530159460147,
            25.501299092302798
          ],
          "out": [
            -83.69583668383875,
            -20.773530159460147,
            -25.501299092302798
          ]
        },
        {}
      ],
      "mirror": {
        "peer": "42104b67-9901-44ec-9612-a81c42220669",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "round": true,
      "w": 5,
      "h": 5,
      "t": 1.25,
      "color": "#f2543e",
      "id": "42104b67-9901-44ec-9612-a81c42220669",
      "name": "Провод передних фар (симм.)",
      "group": "7c49fdbf-86d7-40c4-90eb-efd766abc80f",
      "route": "wire",
      "pts": [
        [
          -520,
          -240,
          580
        ],
        [
          -850,
          -175,
          360
        ],
        [
          -1104.2,
          -95,
          402
        ]
      ],
      "knots": [
        {},
        {
          "in": [
            83.69583668383875,
            -20.773530159460147,
            25.501299092302798
          ],
          "out": [
            -83.69583668383875,
            20.773530159460147,
            -25.501299092302798
          ]
        },
        {}
      ],
      "mirror": {
        "peer": "5f9864ba-75e3-4834-bd03-7b467e754d53",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    }
  ],
  "objects": [
    {
      "id": "fff9c4b2-5bef-4e51-a687-95b9e2bd060c",
      "name": "LED-балка на крыше",
      "category": "object",
      "type": "light",
      "pos": [
        -120,
        0,
        1149
      ],
      "rot": [
        0,
        0,
        180
      ],
      "params": {
        "style": 2,
        "width": 440,
        "height": 64,
        "depth": 65,
        "mountHeight": 24
      },
      "color": "#ffbe18",
      "group": "acd3dfe8-032e-4546-ab57-743f59347027"
    },
    {
      "id": "6affaea2-121c-45ae-bdae-2820cfa7efe2",
      "name": "Фара бамперная (прямоуг.)",
      "category": "object",
      "type": "light",
      "pos": [
        -1140,
        95,
        346
      ],
      "rot": [
        0,
        0,
        180
      ],
      "params": {
        "style": 1,
        "width": 110,
        "height": 68,
        "depth": 65,
        "mountHeight": 22
      },
      "color": "#ffbe18",
      "group": "acd3dfe8-032e-4546-ab57-743f59347027",
      "mirror": {
        "peer": "1acf4f8f-124c-4888-8daf-84890d11c82c",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "1acf4f8f-124c-4888-8daf-84890d11c82c",
      "name": "Фара бамперная (прямоуг.) (симм.)",
      "category": "object",
      "type": "light",
      "pos": [
        -1140,
        -95,
        346
      ],
      "rot": [
        0,
        0,
        -180
      ],
      "params": {
        "style": 1,
        "width": 110,
        "height": 68,
        "depth": 65,
        "mountHeight": 22
      },
      "color": "#ffbe18",
      "group": "acd3dfe8-032e-4546-ab57-743f59347027",
      "mirror": {
        "peer": "6affaea2-121c-45ae-bdae-2820cfa7efe2",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "007a7ab3-7ee8-4e8a-8640-a2cd59414ad1",
      "name": "Защитная пластина днища",
      "category": "object",
      "type": "skid_plate",
      "pos": [
        35.000000000000014,
        -8.881784197001252e-15,
        185.5
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "thickness": 4,
        "margin": 4,
        "mount": -1,
        "normalOffset": 0,
        "cornerRadius": 10,
        "ribStyle": 2,
        "ribHeight": 2,
        "ribPitch": 55,
        "w": 600,
        "d": 400
      },
      "color": "#57627a",
      "group": "acd3dfe8-032e-4546-ab57-743f59347027",
      "sourcePartIds": [
        "58645ab6-bca3-42be-80ab-5935739f1947"
      ]
    },
    {
      "id": "82544f59-ee30-4dda-b8e4-e0051c5cbb35",
      "name": "Моторный щит (перегородка)",
      "category": "primitive",
      "type": "plate",
      "pos": [
        515,
        0,
        420
      ],
      "rot": [
        0,
        90,
        0
      ],
      "params": {
        "w": 380,
        "d": 540,
        "thickness": 5,
        "cornerRadius": 20,
        "holeDiameter": 0
      },
      "color": "#57627a",
      "opacity": 0.72,
      "group": "acd3dfe8-032e-4546-ab57-743f59347027"
    },
    {
      "id": "4fb31a96-de13-463b-881f-af55484d4a90",
      "name": "Передний рычаг подвески",
      "category": "object",
      "type": "a_arm",
      "pos": [
        -880,
        175,
        200
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "mode": 2,
        "reach": 225,
        "upperReach": 200,
        "pivotWidth": 210,
        "armSpacing": 125,
        "armAngle": 0,
        "tubeDiameter": 22,
        "shockOffset": 125,
        "withHub": 1,
        "hubLength": 48,
        "side": 0,
        "frameMounts": 1,
        "mountDepth": 26
      },
      "color": "#3a4250",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "6db4e225-ec6a-475b-a591-13913fd4dbee",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "6db4e225-ec6a-475b-a591-13913fd4dbee",
      "name": "Передний рычаг подвески (симм.)",
      "category": "object",
      "type": "a_arm",
      "pos": [
        -880,
        -175,
        200
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "mode": 2,
        "reach": 225,
        "upperReach": 200,
        "pivotWidth": 210,
        "armSpacing": 125,
        "armAngle": 0,
        "tubeDiameter": 22,
        "shockOffset": 125,
        "withHub": 1,
        "hubLength": 48,
        "side": 1,
        "frameMounts": 1,
        "mountDepth": 26
      },
      "color": "#3a4250",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "4fb31a96-de13-463b-881f-af55484d4a90",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "ec9bb3b3-3b30-4aa8-8b99-b68c865b2d47",
      "name": "Кронштейн переднего аморта верхний",
      "category": "object",
      "type": "bracket",
      "pos": [
        -880,
        175,
        493
      ],
      "rot": [
        180,
        0,
        90
      ],
      "params": {
        "width": 48,
        "height": 56,
        "thickness": 5,
        "holeDiameter": 12,
        "gap": 26
      },
      "color": "#c7d0de",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "58e21757-6b4a-45f9-ad78-80164667e228",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "58e21757-6b4a-45f9-ad78-80164667e228",
      "name": "Кронштейн переднего аморта верхний (симм.)",
      "category": "object",
      "type": "bracket",
      "pos": [
        -880,
        -175,
        493
      ],
      "rot": [
        -180,
        0,
        -90
      ],
      "params": {
        "width": 48,
        "height": 56,
        "thickness": 5,
        "holeDiameter": 12,
        "gap": 26
      },
      "color": "#c7d0de",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "ec9bb3b3-3b30-4aa8-8b99-b68c865b2d47",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "4a08edda-a41f-45d5-b097-bb31b2421fac",
      "name": "Передний амортизатор",
      "category": "object",
      "type": "shock",
      "pos": [
        -880,
        237.5,
        337.5
      ],
      "rot": [
        28,
        0,
        90
      ],
      "params": {
        "length": 267,
        "springDiameter": 64,
        "wireDiameter": 8,
        "coils": 9,
        "bodyDiameter": 40,
        "rodDiameter": 14,
        "eyeDiameter": 24,
        "eyeWidth": 24,
        "mounts": 0
      },
      "color": "#ffbe18",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "f10593de-2f71-415b-a312-58c66773c888",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "f10593de-2f71-415b-a312-58c66773c888",
      "name": "Передний амортизатор (симм.)",
      "category": "object",
      "type": "shock",
      "pos": [
        -880,
        -237.5,
        337.5
      ],
      "rot": [
        -28,
        0,
        -90
      ],
      "params": {
        "length": 267,
        "springDiameter": 64,
        "wireDiameter": 8,
        "coils": 9,
        "bodyDiameter": 40,
        "rodDiameter": 14,
        "eyeDiameter": 24,
        "eyeWidth": 24,
        "mounts": 0
      },
      "color": "#ffbe18",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "4a08edda-a41f-45d5-b097-bb31b2421fac",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "5a5d7d4c-362a-4e61-b99f-830967764d93",
      "name": "Переднее колесо",
      "category": "object",
      "type": "wheel",
      "pos": [
        -880,
        486,
        256
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "diameter": 512,
        "width": 195,
        "rimDiameter": 210,
        "hubDiameter": 100,
        "offset": -32,
        "bolts": 4
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "4a54a864-08c3-4fb7-a3b7-95f1660b7fcb",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "4a54a864-08c3-4fb7-a3b7-95f1660b7fcb",
      "name": "Переднее колесо (симм.)",
      "category": "object",
      "type": "wheel",
      "pos": [
        -880,
        -486,
        256
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "diameter": 512,
        "width": 195,
        "rimDiameter": 210,
        "hubDiameter": 100,
        "offset": 32,
        "bolts": 4
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "5a5d7d4c-362a-4e61-b99f-830967764d93",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "70629252-b223-4294-9167-4905fd39027f",
      "name": "Передний тормоз",
      "category": "object",
      "type": "brake",
      "pos": [
        -880,
        422,
        256.3
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "discDiameter": 205,
        "discThickness": 6,
        "boreDiameter": 48,
        "caliperSize": 56,
        "caliperAngle": 135
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "fb552a09-efd3-4053-9254-26f1baa0a885",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "fb552a09-efd3-4053-9254-26f1baa0a885",
      "name": "Передний тормоз (симм.)",
      "category": "object",
      "type": "brake",
      "pos": [
        -880,
        -422,
        256.3
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "discDiameter": 205,
        "discThickness": 6,
        "boreDiameter": 48,
        "caliperSize": 56,
        "caliperAngle": 135
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "70629252-b223-4294-9167-4905fd39027f",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "1f2f080c-4340-494c-8866-67fa1cea1058",
      "name": "Задний рычаг IRS",
      "category": "object",
      "type": "a_arm",
      "pos": [
        940,
        195,
        200
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "mode": 2,
        "reach": 235,
        "upperReach": 210,
        "pivotWidth": 220,
        "armSpacing": 145,
        "armAngle": 0,
        "tubeDiameter": 24,
        "shockOffset": 135,
        "withHub": 0,
        "hubLength": 48,
        "side": 0,
        "frameMounts": 1,
        "mountDepth": 26
      },
      "color": "#3a4250",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "63a1be40-5c3d-40b4-be8f-841f66a05878",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "63a1be40-5c3d-40b4-be8f-841f66a05878",
      "name": "Задний рычаг IRS (симм.)",
      "category": "object",
      "type": "a_arm",
      "pos": [
        940,
        -195,
        200
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "mode": 2,
        "reach": 235,
        "upperReach": 210,
        "pivotWidth": 220,
        "armSpacing": 145,
        "armAngle": 0,
        "tubeDiameter": 24,
        "shockOffset": 135,
        "withHub": 0,
        "hubLength": 48,
        "side": 1,
        "frameMounts": 1,
        "mountDepth": 26
      },
      "color": "#3a4250",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "1f2f080c-4340-494c-8866-67fa1cea1058",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "8bc81330-5c39-4769-8602-16ed573b8668",
      "name": "Кронштейн заднего аморта верхний",
      "category": "object",
      "type": "bracket",
      "pos": [
        940,
        195,
        566
      ],
      "rot": [
        180,
        0,
        90
      ],
      "params": {
        "width": 48,
        "height": 56,
        "thickness": 5,
        "holeDiameter": 12,
        "gap": 26
      },
      "color": "#c7d0de",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "cb21d117-d647-4ac5-8c1e-1f2023a291c6",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "cb21d117-d647-4ac5-8c1e-1f2023a291c6",
      "name": "Кронштейн заднего аморта верхний (симм.)",
      "category": "object",
      "type": "bracket",
      "pos": [
        940,
        -195,
        566
      ],
      "rot": [
        -180,
        0,
        -90
      ],
      "params": {
        "width": 48,
        "height": 56,
        "thickness": 5,
        "holeDiameter": 12,
        "gap": 26
      },
      "color": "#c7d0de",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "8bc81330-5c39-4769-8602-16ed573b8668",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "a24f29bb-d8c3-4f03-bf15-4333c4f41e4f",
      "name": "Задний амортизатор",
      "category": "object",
      "type": "shock",
      "pos": [
        940,
        262.5,
        374.9
      ],
      "rot": [
        23.8,
        0,
        90
      ],
      "params": {
        "length": 335,
        "springDiameter": 68,
        "wireDiameter": 8.5,
        "coils": 10,
        "bodyDiameter": 42,
        "rodDiameter": 16,
        "eyeDiameter": 26,
        "eyeWidth": 24,
        "mounts": 0
      },
      "color": "#ffbe18",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "e576515b-5e8a-472a-9aa8-607f4babef79",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "e576515b-5e8a-472a-9aa8-607f4babef79",
      "name": "Задний амортизатор (симм.)",
      "category": "object",
      "type": "shock",
      "pos": [
        940,
        -262.5,
        374.9
      ],
      "rot": [
        -23.8,
        0,
        -90
      ],
      "params": {
        "length": 335,
        "springDiameter": 68,
        "wireDiameter": 8.5,
        "coils": 10,
        "bodyDiameter": 42,
        "rodDiameter": 16,
        "eyeDiameter": 26,
        "eyeWidth": 24,
        "mounts": 0
      },
      "color": "#ffbe18",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "a24f29bb-d8c3-4f03-bf15-4333c4f41e4f",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "545a0530-4bef-46c2-919b-3dffcdb8e1d2",
      "name": "Заднее колесо",
      "category": "object",
      "type": "wheel",
      "pos": [
        940,
        505,
        267
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "diameter": 534,
        "width": 240,
        "rimDiameter": 225,
        "hubDiameter": 110,
        "offset": -35,
        "bolts": 4
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "e4ee921d-47e3-4d4c-acaf-809e6da67c24",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "e4ee921d-47e3-4d4c-acaf-809e6da67c24",
      "name": "Заднее колесо (симм.)",
      "category": "object",
      "type": "wheel",
      "pos": [
        940,
        -505,
        267
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "diameter": 534,
        "width": 240,
        "rimDiameter": 225,
        "hubDiameter": 110,
        "offset": 35,
        "bolts": 4
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "545a0530-4bef-46c2-919b-3dffcdb8e1d2",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "0a7e4a12-b54d-4f73-a49a-94161910288a",
      "name": "Задний тормоз",
      "category": "object",
      "type": "brake",
      "pos": [
        940,
        445,
        265.3
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "discDiameter": 220,
        "discThickness": 6,
        "boreDiameter": 50,
        "caliperSize": 60,
        "caliperAngle": 45
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "e5b5e635-495a-4de1-9b97-6374820a796b",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "e5b5e635-495a-4de1-9b97-6374820a796b",
      "name": "Задний тормоз (симм.)",
      "category": "object",
      "type": "brake",
      "pos": [
        940,
        -445,
        265.3
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "discDiameter": 220,
        "discThickness": 6,
        "boreDiameter": 50,
        "caliperSize": 60,
        "caliperAngle": 45
      },
      "color": "#f2543e",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "0a7e4a12-b54d-4f73-a49a-94161910288a",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "d3f30f16-02f0-48a1-942c-9d84bfc4717a",
      "name": "Приводной вал со ШРУС",
      "category": "object",
      "type": "cv_joint",
      "pos": [
        940,
        256,
        265
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "jointDiameter": 82,
        "jointLength": 85,
        "shaftDiameter": 26,
        "shaftLength": 360,
        "articulationDeg": 4
      },
      "color": "#a68afc",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "ff69b218-3bae-4a01-9312-1cbe4ba54605",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "ff69b218-3bae-4a01-9312-1cbe4ba54605",
      "name": "Приводной вал со ШРУС (симм.)",
      "category": "object",
      "type": "cv_joint",
      "pos": [
        940,
        -256,
        265
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "jointDiameter": 82,
        "jointLength": 85,
        "shaftDiameter": 26,
        "shaftLength": 360,
        "articulationDeg": 4
      },
      "color": "#a68afc",
      "group": "e876237d-9f1a-453a-b07b-6670f04bb944",
      "mirror": {
        "peer": "d3f30f16-02f0-48a1-942c-9d84bfc4717a",
        "axis": 1,
        "origin": [
          0,
          0,
          0
        ]
      }
    },
    {
      "id": "4a97e4da-a4f0-4d75-9200-0ea6e74b2bd9",
      "name": "Редуктор задней оси",
      "category": "object",
      "type": "gearbox",
      "pos": [
        940,
        0,
        265
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "length": 210,
        "width": 150,
        "height": 165,
        "centerDistance": 0,
        "shaftDiameter": 22,
        "shaftLength": 35
      },
      "color": "#78b9fa",
      "group": "07071df8-d485-43ab-9f5a-bf89b6d7019f"
    },
    {
      "id": "287ee990-c90a-4a8d-84bb-7bfa2b25e094",
      "name": "Двигатель (4-тактный)",
      "category": "object",
      "type": "engine",
      "pos": [
        690,
        0,
        355
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "length": 310,
        "width": 290,
        "height": 310,
        "shaftDiameter": 22,
        "shaftLength": 55,
        "cylinderTilt": 25
      },
      "color": "#f2543e",
      "group": "07071df8-d485-43ab-9f5a-bf89b6d7019f"
    },
    {
      "id": "8fb57a88-773f-4d57-8331-e718ce2a85aa",
      "name": "Топливный бак",
      "category": "object",
      "type": "fuel_tank",
      "pos": [
        610,
        0,
        720
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "length": 260,
        "width": 220,
        "height": 155,
        "cornerRadius": 24,
        "capDiameter": 50,
        "capHeight": 28
      },
      "color": "#44d0a6",
      "group": "07071df8-d485-43ab-9f5a-bf89b6d7019f"
    },
    {
      "id": "3ccd51af-6629-4a5d-a16f-7d996b3472bd",
      "name": "Аккумулятор (бортовая сеть)",
      "category": "object",
      "type": "battery",
      "pos": [
        550,
        -230,
        213
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "length": 185,
        "width": 125,
        "height": 165,
        "terminalHeight": 20,
        "holdDown": 1
      },
      "color": "#78b9fa",
      "group": "07071df8-d485-43ab-9f5a-bf89b6d7019f"
    },
    {
      "id": "ed279370-4caf-4db4-9f62-1a0c8eb989f9",
      "name": "Радиатор охлаждения",
      "category": "primitive",
      "type": "box",
      "pos": [
        540,
        0,
        940
      ],
      "rot": [
        0,
        18,
        0
      ],
      "params": {
        "w": 60,
        "d": 340,
        "h": 220
      },
      "color": "#78b9fa",
      "group": "07071df8-d485-43ab-9f5a-bf89b6d7019f"
    },
    {
      "id": "b219ddcd-803e-448b-bacf-7d6a18f4a983",
      "name": "Мегафон глушителя (конус)",
      "category": "primitive",
      "type": "cone",
      "pos": [
        940,
        -140,
        495
      ],
      "rot": [
        0,
        78,
        0
      ],
      "params": {
        "bottomDiameter": 40,
        "topDiameter": 88,
        "height": 220,
        "segments": 32
      },
      "color": "#c7d0de",
      "group": "07071df8-d485-43ab-9f5a-bf89b6d7019f"
    },
    {
      "id": "13d615bb-1041-4631-aa9d-abf8528d7f28",
      "name": "Ковш раллийный",
      "category": "object",
      "type": "seat",
      "pos": [
        140,
        0,
        395
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "width": 410,
        "depth": 430,
        "backHeight": 580,
        "reclineDeg": 18,
        "thickness": 60
      },
      "color": "#57627a",
      "group": "6386fe1e-555a-48dd-a916-4ece04076b89"
    },
    {
      "id": "cc8f889a-e5d3-4ace-bf19-4321c65ec88d",
      "name": "Педальный узел (3 педали)",
      "category": "object",
      "type": "pedals",
      "pos": [
        -660,
        0,
        212
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "pedalsCount": 3,
        "width": 255,
        "pedalHeight": 215,
        "baseDepth": 155,
        "angleDeg": 22,
        "masterCyl": 1
      },
      "color": "#ffbe18",
      "group": "6386fe1e-555a-48dd-a916-4ece04076b89"
    },
    {
      "id": "7164251d-26a4-4057-9fbf-4646d5618651",
      "name": "Рулевая колонка и рейка",
      "category": "object",
      "type": "steering",
      "pos": [
        -770,
        0,
        310
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "rackWidth": 360,
        "shaftLength": 560,
        "wheelDiameter": 290,
        "columnAngle": 28,
        "shaftDiameter": 18
      },
      "color": "#ffbe18",
      "group": "6386fe1e-555a-48dd-a916-4ece04076b89"
    },
    {
      "id": "f1d51838-1ceb-45a4-bc72-fdc6bdbefe84",
      "name": "Огнетушитель",
      "category": "primitive",
      "type": "capsule",
      "pos": [
        240,
        265,
        290
      ],
      "rot": [
        0,
        65,
        0
      ],
      "params": {
        "diameter": 90,
        "length": 290,
        "segments": 24
      },
      "color": "#f2543e",
      "group": "6386fe1e-555a-48dd-a916-4ece04076b89"
    },
    {
      "id": "a5638917-42e4-4793-b4aa-1e81ccd31763",
      "name": "Рычаг КПП (стойка)",
      "category": "primitive",
      "type": "cylinder",
      "pos": [
        -145,
        235,
        335
      ],
      "rot": [
        0,
        12,
        0
      ],
      "params": {
        "diameter": 14,
        "height": 250,
        "innerDiameter": 0,
        "segments": 16
      },
      "color": "#c7d0de",
      "group": "6386fe1e-555a-48dd-a916-4ece04076b89"
    },
    {
      "id": "c1b94f69-e043-4ecf-b2bb-fa0b59c293cb",
      "name": "Рукоятка секвентальной КПП",
      "category": "primitive",
      "type": "sphere",
      "pos": [
        -120,
        235,
        465
      ],
      "rot": [
        0,
        0,
        0
      ],
      "params": {
        "diameter": 46,
        "segments": 24
      },
      "color": "#ffbe18",
      "group": "6386fe1e-555a-48dd-a916-4ece04076b89"
    }
  ],
  "customDefs": []
}
