/**
 * 环境侧栏分组单测。
 */

import { describe, expect, it } from 'vitest';

import { buildRegisterPayload, capabilityBadgeText, capabilityTooltip, findNameDuplicates, groupSidebar, imageStartRecipe, isDiscoveredRunning, matchRegisteredEnv, middleEllipsis, psRowMatchesEntry, resolveEnvState, startRecipeFor } from './envs';

const envs = [
  { id: 'pwn@docker', kind: 'docker', name: 'pwn@docker' },
  { id: 'audit-box', kind: 'docker', name: 'audit-box' },
];
const running = [
  { id: 'pwn@docker', status: 'running', driver: 'docker' },
];
const discovered = [
  { id: 'kali-2024', name: 'kali-2024', state: 'powered off', driver: 'vmware' },
  { id: 'pwn@docker', name: 'pwn@docker', state: 'running', driver: 'docker' }, // 已登记 → 不入本机已有
];

describe('groupSidebar', () => {
  it('三组划分：运行中 / 已停止 / 本机已有（去重已登记）', () => {
    const groups = groupSidebar(envs, running, discovered);
    expect(groups.map((g) => g.label)).toEqual(['运行中', '已停止', '本机已有']);
    expect(groups[0].items.map((i) => i.key)).toEqual(['pwn@docker']);
    expect(groups[1].items.map((i) => i.key)).toEqual(['audit-box']);
    expect(groups[2].items.map((i) => i.key)).toEqual(['kali-2024']);
  });

  it('1.7.9：本机条目恒在「运行中」组（无启停语义），不进「已停止」', () => {
    const groups = groupSidebar(
      [...envs, { id: 'local', kind: 'local', name: '本机' }],
      running,
      [],
    );
    // resolveEnvState 单点：local 恒 running
    expect(resolveEnvState({ entry: { id: 'local', kind: 'local' } }, [], [])).toEqual({
      state: 'running',
      startable: false,
    });
    // 运行中组合成行（ps 表达不了本机），带就绪态身份文案
    expect(groups[0].items.map((i) => i.key)).toEqual(['pwn@docker', 'local']);
    expect(groups[0].items[1]).toMatchObject({
      group: 'run',
      kind: 'local',
      detail: '本机 · Windows 宿主',
      startable: false,
    });
    // 不在已停止组
    expect(groups[1].items.map((i) => i.key)).toEqual(['audit-box']);
  });

  it('空组不渲染', () => {
    const groups = groupSidebar([], [], []);
    expect(groups).toEqual([]);
  });

  it('运行中实例用登记名回退', () => {
    const groups = groupSidebar([], [{ id: 'c1', name: '容器一', status: 'running', driver: 'docker' }], []);
    expect(groups[0].items[0].label).toBe('容器一');
  });

  it('1.6.7 #1：命中登记条目时别名压住引擎实例名（改名后运行中行显示别名）', () => {
    const groups = groupSidebar(
      [{ id: 'dev-box', name: '旧靶机', kind: 'docker' }],
      [{ id: 'dev-box', name: 'zhishi-env-pwn-1', status: 'running', driver: 'docker' }],
      [],
    );
    expect(groups[0].items[0].label).toBe('旧靶机');
    // 未命中登记条目 → 保持引擎名兜底
    const orphan = groupSidebar([], [{ id: 'c9', name: 'raw-name', status: 'running', driver: 'docker' }], []);
    expect(orphan[0].items[0].label).toBe('raw-name');
  });
});

describe('startable（1.3.1 ① 启动按钮）', () => {
  const base = { id: 's', name: 's' };

  it('docker/vm 带 recipeId → 启动按钮可用', () => {
    const groups = groupSidebar(
      [
        { ...base, kind: 'docker', recipeId: 'pwn' },
        { ...base, id: 'v', kind: 'vm', recipeId: 'rev' },
        { ...base, id: 'x', kind: 'ssh' },
      ],
      [],
      [],
    );
    const stop = groups.find((g) => g.label === '已停止');
    expect(stop).toBeDefined();
    const byKey = new Map(stop!.items.map((i) => [i.key, i]));
    expect(byKey.get('s')?.startable).toBe(true);
    expect(byKey.get('s')?.recipeId).toBe('pwn');
    expect(byKey.get('v')?.startable).toBe(true);
    expect(byKey.get('x')?.startable).toBe(false); // ssh 无配方不可启
  });

  it('1.5.10：只绑 recipeIds（无 recipeId）的登记条目也可启动', () => {
    const groups = groupSidebar(
      [{ ...base, kind: 'docker', recipeIds: ['pentest', 'pwn'] }],
      [],
      [],
    );
    const stop = groups.find((g) => g.label === '已停止');
    expect(stop?.items[0].startable).toBe(true);
    // 启动配方缺省 = 绑定集合首项
    expect(stop?.items[0].recipeId).toBe('pentest');
    // recipeId 空串但 recipeIds 非空 → 仍可启动
    expect(
      resolveEnvState(
        { entry: { id: 'd', kind: 'vm', recipeId: '', recipeIds: ['rev'] } },
        [],
        [],
      ).startable,
    ).toBe(true);
    // 两者皆空 → 不可启动
    expect(
      resolveEnvState({ entry: { id: 'd', kind: 'docker', recipeIds: [] } }, [], []).startable,
    ).toBe(false);
  });

  it('运行中 / 本机已有组永不可启动（已在跑 / 未登记）', () => {
    const groups = groupSidebar(
      [{ ...base, kind: 'docker', recipeId: 'pwn' }],
      [{ id: 's', status: 'running', driver: 'docker' }],
      [{ id: 'k', name: 'k', state: 'powered off', driver: 'vmware' }],
    );
    const run = groups.find((g) => g.label === '运行中');
    const unreg = groups.find((g) => g.label === '本机已有');
    expect(run?.items[0].startable).toBe(false);
    expect(unreg?.items[0].startable).toBe(false);
  });
});

describe('startRecipeFor（1.5.10 startEnv 的 up 配方回落）', () => {
  it('主配方优先；缺省 = 绑定集合首项；再回落条目 id（旧语义保留）', () => {
    expect(startRecipeFor({ id: 'e', recipeId: 'pwn', recipeIds: ['pentest'] })).toBe('pwn');
    expect(startRecipeFor({ id: 'e', recipeIds: ['pentest', 'pwn'] })).toBe('pentest');
    expect(startRecipeFor({ id: 'e' })).toBe('e');
    expect(startRecipeFor({ id: 'e', recipeIds: [] })).toBe('e');
  });
});

describe('buildRegisterPayload（1.3.5 选中即注册；1.3.7 起 vm id = vmName「实例即环境」）', () => {
  it('docker → docker-<名> { kind:docker, container }', () => {
    expect(
      buildRegisterPayload({ id: 'abc123', name: 'kali-2024', state: 'Up 3 hours', driver: 'docker' }),
    ).toEqual({ id: 'docker-kali-2024', kind: 'docker', container: 'kali-2024' });
  });

  it('vmware → id = vmName = vmx 文件 stem（去 .vmx 后缀）', () => {
    expect(
      buildRegisterPayload({
        id: 'E:\\vms\\kali.vmx',
        name: 'kali.vmx',
        state: 'unknown',
        driver: 'vmware',
        vmx: 'E:\\vms\\kali.vmx',
        osFamily: 'linux',
      }),
    ).toEqual({
      id: 'kali',
      kind: 'vm',
      vmName: 'kali',
      vmx: 'E:\\vms\\kali.vmx',
      name: 'kali',
      osFamily: 'linux',
    });
  });

  it('hyperv / vbox → id = vmName（无 vmx，仅带 name/osFamily）', () => {
    expect(
      buildRegisterPayload({ id: 'win11', name: 'win11', state: 'Running', driver: 'hyperv', osFamily: 'windows' }),
    ).toEqual({ id: 'win11', kind: 'vm', vmName: 'win11', name: 'win11', osFamily: 'windows' });
    expect(buildRegisterPayload({ id: 'kali', name: 'kali', driver: 'vbox' })).toEqual({
      id: 'kali',
      kind: 'vm',
      vmName: 'kali',
      name: 'kali',
    });
  });

  it('VM 名含非法字符 → id 净化（registry ID_PATTERN），vmName 保留原名', () => {
    expect(
      buildRegisterPayload({ id: 'w', name: 'Windows 10 x64', driver: 'hyperv' }),
    ).toEqual({ id: 'Windows-10-x64', kind: 'vm', vmName: 'Windows 10 x64', name: 'Windows 10 x64' });
    // 净化后为空（全是非法字符）→ null
    expect(buildRegisterPayload({ id: 'w', name: '中文虚拟机', driver: 'hyperv' })).toBeNull();
  });

  it('名字缺失 / 未知驱动 → null（调用方 toast）', () => {
    expect(buildRegisterPayload({ id: 'x', name: '', driver: 'docker' })).toBeNull();
    expect(buildRegisterPayload({ id: 'x', name: '  ', driver: 'vmware' })).toBeNull();
    expect(buildRegisterPayload({ id: 'x', name: 'x', driver: 'ssh' })).toBeNull();
    expect(buildRegisterPayload({ id: 'x', driver: 'docker' })).toBeNull();
  });

  it('1.3.7 实机修复 B：extras.address 仅 VM 透传，docker 不带', () => {
    expect(
      buildRegisterPayload(
        { id: 'E:\\vms\\fuzz.vmx', name: 'fuzz.vmx', driver: 'vmware', vmx: 'E:\\vms\\fuzz.vmx' },
        { address: '192.168.56.20', user: 'root', keyPath: '~/.ssh/id_ed25519' },
      ),
    ).toEqual({
      id: 'fuzz',
      kind: 'vm',
      vmName: 'fuzz',
      vmx: 'E:\\vms\\fuzz.vmx',
      name: 'fuzz',
      address: '192.168.56.20',
      user: 'root',
      keyPath: '~/.ssh/id_ed25519',
    });
    // docker 载荷不带 address/user/keyPath（容器通道不需要——1.5.10）
    expect(
      buildRegisterPayload(
        { id: 'c1', name: 'kali', driver: 'docker' },
        { address: '10.0.0.9', user: 'root', keyPath: '~/.ssh/id_ed25519', recipeIds: ['pentest'] },
      ),
    ).toEqual({ id: 'docker-kali', kind: 'docker', container: 'kali', recipeIds: ['pentest'] });
    // 空串 address 视同未填（逐字段空值剔除）
    expect(
      buildRegisterPayload({ id: 'v', name: 'kali', driver: 'vbox' }, { address: '' }),
    ).toEqual({ id: 'kali', kind: 'vm', vmName: 'kali', name: 'kali' });
  });
});

// ===== 1.3.7 实机修复 A：本机发现 ↔ 已登记 同族匹配（防重复登记） =====

describe('matchRegisteredEnv（1.3.7 实机修复 A）', () => {
  const ENVS = [
    { id: 'fuzz', kind: 'vm', name: 'fuzz', vmName: 'fuzz', vmx: 'E:\\VMs\\fuzz\\vmware-fuzz.vmx' },
    { id: 'docker-kali', kind: 'docker', container: 'kali-2024' },
  ];

  it('vmx 路径归一化命中（大小写 / 正反斜杠不敏感）', () => {
    const d = { id: 'vmware-e:/vms/fuzz/vmware-fuzz.vmx', name: 'vmware-fuzz.vmx', driver: 'vmware', vmx: 'e:/VMs/fuzz/vmware-fuzz.vmx/' };
    expect(matchRegisteredEnv(d, ENVS)?.id).toBe('fuzz');
  });

  it('vmName 命中（vmware discover 名去 .vmx stem；大小写不敏感）', () => {
    const d = { id: 'x', name: 'Fuzz.vmx', driver: 'vmware' }; // 无 vmx 也能按名命中
    expect(matchRegisteredEnv(d, ENVS)?.id).toBe('fuzz');
    // hyperv/vbox 的 name 即 VM 名
    expect(matchRegisteredEnv({ id: 'y', name: 'fuzz', driver: 'hyperv' }, ENVS)?.id).toBe('fuzz');
  });

  it('docker container 命中（entry.container === discovered.name，精确）', () => {
    expect(matchRegisteredEnv({ id: 'abc123', name: 'kali-2024', driver: 'docker' }, ENVS)?.id).toBe('docker-kali');
  });

  it('无命中 → null（不同 VM / 不同容器 / 未知驱动）', () => {
    expect(matchRegisteredEnv({ id: 'z', name: 'other.vmx', driver: 'vmware', vmx: 'D:\\vms\\other.vmx' }, ENVS)).toBeNull();
    expect(matchRegisteredEnv({ id: 'z', name: 'alpine', driver: 'docker' }, ENVS)).toBeNull();
    expect(matchRegisteredEnv({ id: 'z', name: 'kali-2024', driver: 'unknown' }, ENVS)).toBeNull();
    expect(matchRegisteredEnv({ id: 'z', name: 'x', driver: 'vmware' }, [])).toBeNull();
  });

  it('groupSidebar：同族命中 → 带 registeredAs 徽章（detail 标注已登记为 X）', () => {
    const groups = groupSidebar(
      [{ id: 'fuzz', kind: 'vm', name: 'fuzz', vmName: 'fuzz', vmx: 'E:\\VMs\\fuzz\\vmware-fuzz.vmx' }],
      [],
      [{ id: 'vmware-e:/vms/fuzz/vmware-fuzz.vmx', name: 'vmware-fuzz.vmx', driver: 'vmware', vmx: 'E:\\VMs\\fuzz\\vmware-fuzz.vmx' }],
    );
    const unreg = groups.find((g) => g.label === '本机已有')!;
    expect(unreg.items).toHaveLength(1);
    expect(unreg.items[0].registeredAs).toEqual({ key: 'fuzz', label: 'fuzz' });
    expect(unreg.items[0].detail).toContain('已登记为 fuzz');
  });

  it('groupSidebar：未命中的 discover 条目保持无徽章（可登记）', () => {
    const groups = groupSidebar(
      [{ id: 'fuzz', kind: 'vm', vmName: 'fuzz' }],
      [],
      [{ id: 'x', name: 'kali-2024', state: 'powered off', driver: 'vmware' }],
    );
    const unreg = groups.find((g) => g.label === '本机已有')!;
    expect(unreg.items[0].registeredAs).toBeUndefined();
    expect(unreg.items[0].detail).toContain('未登记');
  });
});

describe('isDiscoveredRunning（1.3.5 登记后是否切入）', () => {
  it('docker Up / VM running → true；停着/unknown → false', () => {
    expect(isDiscoveredRunning({ id: 'd', state: 'Up 3 hours', driver: 'docker' })).toBe(true);
    expect(isDiscoveredRunning({ id: 'd', state: 'Up About a minute', driver: 'docker' })).toBe(true);
    expect(isDiscoveredRunning({ id: 'd', state: 'Exited (0) 2 days ago', driver: 'docker' })).toBe(false);
    expect(isDiscoveredRunning({ id: 'v', state: 'Running', driver: 'hyperv' })).toBe(true);
    expect(isDiscoveredRunning({ id: 'v', state: 'powered off', driver: 'vmware' })).toBe(false);
    expect(isDiscoveredRunning({ id: 'v', state: 'unknown', driver: 'vmware' })).toBe(false);
    expect(isDiscoveredRunning({ id: 'v' })).toBe(false);
  });
});


// ===== 1.5.10：「本机已有」接入镜像行（docker-image 驱动） =====

describe('镜像行（1.5.10 镜像为主三层模型）', () => {
  const IMAGE = {
    driver: 'docker-image',
    id: 'zhishi-env-pwn:latest',
    name: 'zhishi-env-pwn:latest',
    image: 'zhishi-env-pwn:latest',
    recipeId: 'pwn',
  };

  it('镜像条目进本机已有组：kind/配方/detail 带镜像语义，无登记徽章', () => {
    const groups = groupSidebar([], [], [IMAGE]);
    const unreg = groups.find((g) => g.label === '本机已有')!;
    expect(unreg.items).toHaveLength(1);
    const item = unreg.items[0];
    expect(item.kind).toBe('docker-image');
    expect(item.label).toBe('zhishi-env-pwn:latest');
    expect(item.recipeId).toBe('pwn'); // 「启动为环境」的 up 配方
    expect(item.detail).toContain('镜像');
    expect(item.detail).toContain('pwn');
    expect(item.registeredAs).toBeUndefined();
    expect(item.startable).toBe(false); // 启动语义在行按钮，不走准入闸
  });

  it('镜像行与容器/VM 发现条目同组共存（不互相去重）', () => {
    const groups = groupSidebar([], [], [
      { id: 'c1', name: 'kali-2024', state: 'Exited (0)', driver: 'docker' },
      IMAGE,
      { id: 'v1', name: 'win11', driver: 'hyperv' },
    ]);
    const unreg = groups.find((g) => g.label === '本机已有')!;
    expect(unreg.items.map((i) => i.kind)).toEqual(['docker', 'docker-image', 'hyperv']);
  });

  it('imageStartRecipe：docker-image 且 recipeId 非空 → up 配方；否则 null', () => {
    expect(imageStartRecipe(IMAGE)).toBe('pwn');
    expect(imageStartRecipe({ ...IMAGE, recipeId: '' })).toBeNull();
    expect(imageStartRecipe({ ...IMAGE, recipeId: '  ' })).toBeNull();
    expect(imageStartRecipe({ id: 'c1', driver: 'docker' })).toBeNull();
    expect(imageStartRecipe({ id: 'v1', driver: 'hyperv' })).toBeNull();
  });
});


// ===== 1.3.7 场景 3：能力集合（现场推导）透明展示 =====

describe('能力徽章（1.3.7 场景 3）', () => {
  it('已停止/运行中条目带 capabilityDomains → capability 进侧栏项', () => {
    const groups = groupSidebar(
      [
        { id: 'pwn-box', kind: 'docker', recipeId: 'pwn', capabilityDomains: ['binary', 'pentest'], capabilityDerivedAt: '2026-08-25T12:00:00Z' },
        { id: 'legacy', kind: 'docker' }, // 存量条目无字段 → 无徽章
      ],
      [{ id: 'run-1', status: 'running', driver: 'docker' }],
      [],
    );
    const stop = groups.find((g) => g.label === '已停止')!.items;
    expect(stop.find((i) => i.key === 'pwn-box')?.capability).toEqual({
      domains: ['binary', 'pentest'],
      derivedAt: '2026-08-25T12:00:00Z',
    });
    expect(stop.find((i) => i.key === 'legacy')?.capability).toBeUndefined();
  });

  it('运行中条目经登记条目反查能力集合', () => {
    const groups = groupSidebar(
      [{ id: 'r1', kind: 'docker', capabilityDomains: ['pentest'] }],
      [{ id: 'r1', status: 'running', driver: 'docker' }],
      [],
    );
    expect(groups[0].items[0].capability?.domains).toEqual(['pentest']);
  });

  it('徽章文案与 tooltip（含探测时间）', () => {
    const cap = { domains: ['pentest', 'binary'], derivedAt: '2026-08-25T12:00:00Z' };
    expect(capabilityBadgeText(cap)).toBe('能力：pentest · binary');
    expect(capabilityTooltip(cap)).toContain('能力：pentest · binary');
    expect(capabilityTooltip(cap)).toContain('现场推导');
    expect(capabilityTooltip(cap)).toContain('2026-08-25T12:00:00Z');
  });

  it('空能力集合视同未推导（不出徽章）', () => {
    const groups = groupSidebar([{ id: 'e', kind: 'docker', capabilityDomains: [] }], [], []);
    expect(groups[0].items[0].capability).toBeUndefined();
  });

  it('1.4.9：集合内工具口径进徽章与 tooltip（在场 M/N + 缺失清单 + 缺 N 标记）', () => {
    const groups = groupSidebar(
      [{
        id: 'e1',
        kind: 'vm',
        capabilityDomains: ['binary'],
        capabilityDerivedAt: '2026-08-29T00:00:00Z',
        capabilityTools: { total: 9, missing: ['opengrep', 'joern'] },
      }],
      [],
      [],
    );
    const cap = groups[0].items[0].capability!;
    expect(cap.toolsTotal).toBe(9);
    expect(cap.toolsMissing).toEqual(['opengrep', 'joern']);
    expect(capabilityBadgeText(cap)).toBe('能力：binary · 缺2');
    const tip = capabilityTooltip(cap);
    expect(tip).toContain('工具在场 7/9');
    expect(tip).toContain('opengrep、joern');
    // 无缺失 → 徽章不带缺口标记
    expect(capabilityBadgeText({ domains: ['binary'], toolsTotal: 9, toolsMissing: [] })).toBe('能力：binary');
  });

  it('1.5.7：待装口径进徽章与 tooltip（缺 0 待装 2）', () => {
    const groups = groupSidebar(
      [{
        id: 'e2',
        kind: 'vm',
        capabilityDomains: ['binary'],
        capabilityTools: { total: 9, missing: [], toolsPending: 2 },
        capabilityPending: ['joern', 'zap'],
      }],
      [],
      [],
    );
    const cap = groups[0].items[0].capability!;
    // capabilityOf 透传：capabilityPending → toolsPending
    expect(cap.toolsPending).toEqual(['joern', 'zap']);
    expect(capabilityBadgeText(cap)).toBe('能力：binary · 待装2');
    const tip = capabilityTooltip(cap);
    // 待装不在场也不算缺失：在场 7/9（9 - 0 缺 - 2 待装）
    expect(tip).toContain('工具在场 7/9');
    expect(tip).toContain('待装（2）：joern、zap');
    expect(tip).toContain('首跑自动安装中，稍候或手动刷新');
    // 待装不出「补齐环境」引导（那是 missing 的语义）
    expect(tip).not.toContain('补齐环境');
  });

  it('1.5.7：缺与待装同时出现（缺 1 待装 1）', () => {
    const cap = {
      domains: ['binary'],
      toolsTotal: 9,
      toolsMissing: ['opengrep'],
      toolsPending: ['joern'],
    };
    expect(capabilityBadgeText(cap)).toBe('能力：binary · 缺1 · 待装1');
    const tip = capabilityTooltip(cap);
    expect(tip).toContain('工具在场 7/9');
    expect(tip).toContain('声明了但环境里没有（1）：opengrep——可用「⋯ → 安装缺失工具」安装');
    expect(tip).toContain('待装（1）：joern——首跑自动安装中，稍候或手动刷新');
  });

  it('1.5.7：无缺无待装 → 徽章与 tooltip 不带缺口/待装标记（全无）', () => {
    const cap = { domains: ['binary'], toolsTotal: 9, toolsMissing: [], toolsPending: [] };
    expect(capabilityBadgeText(cap)).toBe('能力：binary');
    const tip = capabilityTooltip(cap);
    expect(tip).toContain('工具在场 9/9');
    expect(tip).not.toContain('待装');
  });

  it('1.5.7：混合形态（域截断 +N 与缺/待装标记叠加）', () => {
    const cap = {
      domains: ['binary', 'pentest', 'ai-security'],
      toolsTotal: 9,
      toolsMissing: ['opengrep'],
      toolsPending: ['joern', 'zap'],
    };
    expect(capabilityBadgeText(cap)).toBe('能力：binary · pentest +1 · 缺1 · 待装2');
    expect(capabilityTooltip(cap)).toContain('待装（2）：joern、zap');
  });
});


// ===== 1.3.8 ②：三态判定单点（resolveEnvState） =====

describe('resolveEnvState（1.3.8 ② 三态判定唯一事实源）', () => {
  const ENVS = [
    { id: 'fuzz', kind: 'vm', name: 'fuzz', vmName: 'fuzz', vmx: 'E:\\VMs\\fuzz\\vmware-fuzz.vmx', recipeId: 'fuzz' },
    { id: 'docker-kali', kind: 'docker', container: 'kali-2024', recipeId: 'pentest' },
    { id: 'hop', kind: 'ssh' },
  ];

  it('登记条目 + ps 命中 → running（不可启动）', () => {
    const st = resolveEnvState({ entry: ENVS[1] }, [{ id: 'docker-kali', status: 'running' }], ENVS);
    expect(st).toEqual({ state: 'running', startable: false });
  });

  it('登记条目 + ps 未命中 → stopped；docker/vm 带 recipeId 才可启动', () => {
    expect(resolveEnvState({ entry: ENVS[0] }, [], ENVS)).toEqual({ state: 'stopped', startable: true });
    expect(resolveEnvState({ entry: ENVS[1] }, [], ENVS)).toEqual({ state: 'stopped', startable: true });
    // ssh 无配方 → 不可启动
    expect(resolveEnvState({ entry: ENVS[2] }, [], ENVS)).toEqual({ state: 'stopped', startable: false });
    // docker 但 recipeId 空串 → 不可启动
    expect(
      resolveEnvState({ entry: { id: 'd', kind: 'docker', recipeId: '' } }, [], ENVS).startable,
    ).toBe(false);
  });

  it('发现条目 → unregistered；同族命中带 registeredAs，未命中则不带', () => {
    const hit = resolveEnvState(
      { discovered: { id: 'abc', name: 'kali-2024', driver: 'docker', state: 'Exited (0)' } },
      [],
      ENVS,
    );
    expect(hit.state).toBe('unregistered');
    expect(hit.registeredAs).toEqual({ key: 'docker-kali', label: 'docker-kali' });
    expect(hit.localStopped).toBe(true);

    const miss = resolveEnvState(
      { discovered: { id: 'v', name: 'other.vmx', driver: 'vmware', state: 'unknown' } },
      [],
      ENVS,
    );
    expect(miss.state).toBe('unregistered');
    expect(miss.registeredAs).toBeUndefined();
    expect(miss.localStopped).toBe(false);
  });

  it('发现条目停止态判定：exit / powered / saved → localStopped', () => {
    for (const state of ['Exited (1)', 'powered off', 'Saved']) {
      expect(
        resolveEnvState({ discovered: { id: 'x', name: 'x', driver: 'docker', state } }, [], []).localStopped,
      ).toBe(true);
    }
    expect(
      resolveEnvState({ discovered: { id: 'x', name: 'x', driver: 'docker', state: 'Up 2 hours' } }, [], [])
        .localStopped,
    ).toBe(false);
  });

  it('防御：空身份 → unregistered，不炸', () => {
    expect(resolveEnvState({}, [], [])).toEqual({ state: 'unregistered', startable: false });
  });

  it('与 groupSidebar 同口径：stopped/unregistered 行的 startable 与 registeredAs 一致', () => {
    const groups = groupSidebar(ENVS, [], [{ id: 'abc', name: 'kali-2024', driver: 'docker', state: 'Exited (0)' }]);
    const stop = groups.find((g) => g.label === '已停止')!.items;
    const unreg = groups.find((g) => g.label === '本机已有')!.items;
    for (const e of ENVS) {
      const st = resolveEnvState({ entry: e }, [], ENVS);
      const item = stop.find((i) => i.key === e.id)!;
      expect(item.startable).toBe(st.startable);
    }
    expect(unreg[0].registeredAs).toEqual(
      resolveEnvState({ discovered: { id: 'abc', name: 'kali-2024', driver: 'docker', state: 'Exited (0)' } }, [], ENVS)
        .registeredAs,
    );
  });
});


// ===== 1.3.8 B1：docker ps 行 ↔ 登记条目的匹配键统一 =====

describe('psRowMatchesEntry（1.3.8 B1）', () => {
  const entry = { id: 'zhishi-pwn-a3f2', kind: 'docker', container: 'zhishi-pwn-a3f2' };

  it('主键 id 相等即命中（服务端已归一 docker 行 id 为条目 id）', () => {
    expect(psRowMatchesEntry({ id: 'zhishi-pwn-a3f2', driver: 'docker' }, entry)).toBe(true);
  });

  it('兜底：docker 短 id 行按 row.name === entry.container 命中', () => {
    expect(
      psRowMatchesEntry({ id: 'a3f2b1c4d5e6', name: 'zhishi-pwn-a3f2', driver: 'docker' }, entry),
    ).toBe(true);
  });

  it('不误伤：容器名不同不命中；非 docker 条目不走容器名兜底', () => {
    expect(psRowMatchesEntry({ id: 'x', name: 'other', driver: 'docker' }, entry)).toBe(false);
    expect(
      psRowMatchesEntry(
        { id: 'x', name: 'fuzz', driver: 'vm' },
        { id: 'fuzz-env', kind: 'vm', container: 'fuzz' },
      ),
    ).toBe(false);
  });
});

describe('groupSidebar — B1 docker 双身份收敛', () => {
  it('短 id docker 行 ∩ 登记条目 → 只落「运行中」一组，条目不再重复落「已停止」', () => {
    const groups = groupSidebar(
      [{ id: 'zhishi-pwn-a3f2', kind: 'docker', container: 'zhishi-pwn-a3f2', recipeId: 'pwn' }],
      [{ id: 'a3f2b1c4d5e6', name: 'zhishi-pwn-a3f2', status: 'Up 2 hours', driver: 'docker' }],
      [],
    );
    expect(groups.map((g) => g.label)).toEqual(['运行中']);
    // key 归一为条目 id——environment/select 只认登记 id，短 id 会落悬空 selection
    expect(groups[0].items[0].key).toBe('zhishi-pwn-a3f2');
    expect(groups[0].items[0].kind).toBe('docker');
  });

  it('resolveEnvState 同口径：短 id docker 行命中 → 条目状态 running', () => {
    const entry = { id: 'zhishi-pwn-a3f2', kind: 'docker', container: 'zhishi-pwn-a3f2', recipeId: 'pwn' };
    const st = resolveEnvState(
      { entry },
      [{ id: 'a3f2b1c4d5e6', name: 'zhishi-pwn-a3f2', driver: 'docker' }],
      [entry],
    );
    expect(st.state).toBe('running');
  });
});

describe('middleEllipsis（1.7.3 长名中间省略）', () => {
  it('短名原样', () => {
    expect(middleEllipsis('pwn-vm')).toBe('pwn-vm');
    expect(middleEllipsis('12345678', 8)).toBe('12345678');
  });

  it('长名首尾保留、中间 …', () => {
    const s = 'zhishi-env-fuzz-a1b2c3d4';
    const r = middleEllipsis(s, 20);
    expect(r.length).toBe(20);
    expect(r.startsWith('zhishi-env')).toBe(true);
    expect(r.endsWith('b2c3d4')).toBe(true);
    expect(r).toContain('…');
  });

  it('max < 5 时直接截头（退化为前缀截断）', () => {
    expect(middleEllipsis('abcdefghij', 4)).toBe('abcd');
  });
});

describe('findNameDuplicates（2.0-M1 台账治理：同名环境发现）', () => {
  it('无同名 → 空数组', () => {
    expect(findNameDuplicates([
      { id: 'a', kind: 'docker', name: 'a' },
      { id: 'b', kind: 'docker', name: 'b' },
    ])).toEqual([]);
  });

  it('同名双条目成组；运行中优先做建议保留', () => {
    const groups = findNameDuplicates([
      { id: 'fuzz-old', kind: 'docker', name: 'fuzz' },
      { id: 'fuzz', kind: 'docker', name: 'fuzz' },
    ], ['fuzz']);
    expect(groups.length).toBe(1);
    expect(groups[0].name).toBe('fuzz');
    expect(groups[0].members.length).toBe(2);
    expect(groups[0].suggestKeepId).toBe('fuzz');
  });

  it('大小写与空白不敏感：Fuzz / fuzz 同组；都未运行取先出现者', () => {
    const groups = findNameDuplicates([
      { id: 'x1', kind: 'docker', name: ' Fuzz ' },
      { id: 'x2', kind: 'docker', name: 'fuzz' },
    ]);
    expect(groups.length).toBe(1);
    expect(groups[0].suggestKeepId).toBe('x1');
  });

  it('缺 name 用 id 归一化参与查重（same id 不算重名——id 唯一）', () => {
    const groups = findNameDuplicates([
      { id: 'kali', kind: 'vm' },
      { id: 'kali2', kind: 'vm', name: 'kali' },
    ]);
    expect(groups.length).toBe(1);
    expect(groups[0].suggestKeepId).toBe('kali');
  });
});
