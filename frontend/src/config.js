export const DEFAULT_CONFIG = {
  brandId: 1,
  pm: {
    name: 'Angela',
    email: 'angela@company.com',
    department: 'PM / Google Product Team'
  },
  sources: {
    workspaceCompare: 'https://knowledge.workspace.google.com/admin/getting-started/editions/compare-business-editions?hl=zh-Hant',
    gcpCompare: 'https://docs.cloud.google.com/docs/get-started/aws-azure-gcp-service-comparison?hl=zh-tw',
    geminiEnterprise: 'https://docs.cloud.google.com/gemini/enterprise/docs/editions?hl=zh-tw'
  },
  quickPrompts: ['Gemini 差別', 'AI 方案怎麼選', 'GCP 怎麼報價', '我要報價'],
  tips: [
    'Gemini 產品：先確認使用情境、席次、人數與是否需要 Enterprise Search。',
    'GCP 報價：若未有估算，用儲值金或預估用量 USD 先建立需求。',
    '送出前會先進 Email 預覽，業務可以修改內容再通知 PM。'
  ]
};

export const FORM_SECTIONS = [
  {
    title: '區塊一：業務資料',
    description: '填寫本次需求的內部負責窗口。',
    fields: [
      { name: 'salesCompany', label: '公司名稱', required: true, placeholder: '例如：資訊股份有限公司' },
      { name: 'salesName', label: '業務姓名', required: true, placeholder: '例如：王小明' },
      { name: 'salesEmail', label: '業務Email', required: true, type: 'email', placeholder: 'sales@company.com' }
    ]
  },
  {
    title: '區塊二：客戶公司資料',
    description: '建檔與後續開通會使用的客戶基本資料。',
    fields: [
      { name: 'customerCompany', label: '公司名稱', required: true, placeholder: '例如：ABC 科技股份有限公司' },
      { name: 'taxId', label: '公司統編', placeholder: '例如：12345678' },
      { name: 'country', label: '所屬國家', placeholder: '例如：Taiwan' },
      { name: 'address', label: '公司地址', placeholder: '例如：台北市信義區...' },
      { name: 'employeeCount', label: '員工人數', placeholder: '例如：120' },
      { name: 'industry', label: '公司產業別', placeholder: '例如：製造業 / 金融業 / 零售業' }
    ]
  },
  {
    title: '區塊三：客戶聯絡人資料',
    description: '主要技術與商務窗口資料。',
    fields: [
      { name: 'contactName', label: '客戶聯絡人姓名', required: true, placeholder: '例如：林小姐' },
      { name: 'contactDepartment', label: '客戶聯絡人部門', placeholder: '例如：資訊部' },
      { name: 'contactTitle', label: '客戶聯絡人職稱', placeholder: '例如：IT Manager' },
      { name: 'contactEmail', label: '客戶聯絡人Email', required: true, type: 'email', placeholder: 'customer@example.com' },
      { name: 'contactPhone', label: '客戶聯絡人電話', placeholder: '例如：02-1234-5678' },
      { name: 'contactMobile', label: '客戶聯絡人手機', placeholder: '例如：0912-345-678' }
    ]
  },
  {
    title: '區塊四：GCP/GWS 授權方案及管理帳號',
    description: '方案、網域與管理帳號資訊。',
    fields: [
      { name: 'subscription', label: '訂閱版本及授權數量（僅適用GWS）', required: true, placeholder: '例如：Gemini Enterprise 50U / Workspace Business Plus 100U' },
      { name: 'domain', label: '網域', required: true, placeholder: 'example.com' },
      { name: 'adminAccount', label: '客戶使用 GCP/GWS 之帳號（需使用上述網域）', placeholder: 'admin@example.com' },
      { name: 'backupEmail', label: '備用Email（需與上述網域不同，並確認可收信）', placeholder: 'backup@gmail.com' },
      { name: 'useCase', label: '使用情境', placeholder: '辦公 / AI 使用 / 開發用途' },
      { name: 'gcpUsageUsd', label: 'GCP 預估用量（USD）', placeholder: '例如：500 / 1000 / 尚未確認' }
    ]
  }
];

export const emptyForm = FORM_SECTIONS.flatMap((s) => s.fields).reduce((acc, field) => {
  acc[field.name] = '';
  return acc;
}, {});
