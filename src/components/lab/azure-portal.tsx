"use client";

import { useEffect, useMemo, useState } from "react";
import {
  EMPTY_STATE,
  EXERCISES,
  REGIONS,
  validate,
} from "@/lib/lab/exercises";
import type {
  LabState,
  Nsg,
  NsgRule,
  ResourceGroup,
  Region,
  RuleAccess,
  RuleDirection,
  RuleProtocol,
  Subnet,
  ValidationResult,
  VNet,
} from "@/lib/lab/exercises";

const STORAGE_KEY = "bazure.lab.portal.v1";

const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

type Blade = "rg" | "vnet" | "nsg" | null;

export function AzurePortal() {
  const [state, setState] = useState<LabState>(EMPTY_STATE);
  const [exerciseId, setExerciseId] = useState(EXERCISES[0].id);
  const [blade, setBlade] = useState<Blade>(null);
  const [result, setResult] = useState<ValidationResult | null>(null);

  const exercise = useMemo(
    () => EXERCISES.find((e) => e.id === exerciseId) ?? EXERCISES[0],
    [exerciseId],
  );

  // Carga/guardado en localStorage (se ejecuta solo en el cliente).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) setState(JSON.parse(raw) as LabState);
    } catch {
      /* ignora datos corruptos */
    }
  }, []);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* almacenamiento no disponible */
    }
  }, [state]);

  const live = useMemo(() => validate(state, exercise), [state, exercise]);

  function reset() {
    setState(EMPTY_STATE);
    setResult(null);
  }

  function changeExercise(id: string) {
    setExerciseId(id);
    setResult(null);
  }

  /* ---- mutaciones ---- */
  const addRg = (rg: Omit<ResourceGroup, "id">) =>
    setState((s) => ({ ...s, resourceGroups: [...s.resourceGroups, { ...rg, id: uid() }] }));

  const addVnet = (vnet: Omit<VNet, "id">) =>
    setState((s) => ({ ...s, vnets: [...s.vnets, { ...vnet, id: uid() }] }));

  const addNsg = (nsg: Omit<Nsg, "id">) =>
    setState((s) => ({ ...s, nsgs: [...s.nsgs, { ...nsg, id: uid() }] }));

  const removeRg = (id: string) =>
    setState((s) => ({
      resourceGroups: s.resourceGroups.filter((r) => r.id !== id),
      vnets: s.vnets.filter((v) => v.rgId !== id),
      nsgs: s.nsgs.filter((n) => n.rgId !== id),
    }));

  const removeVnet = (id: string) =>
    setState((s) => ({ ...s, vnets: s.vnets.filter((v) => v.id !== id) }));

  const removeNsg = (id: string) =>
    setState((s) => ({
      ...s,
      nsgs: s.nsgs.filter((n) => n.id !== id),
      vnets: s.vnets.map((v) => ({
        ...v,
        subnets: v.subnets.map((sub) =>
          sub.nsgId === id ? { ...sub, nsgId: null } : sub,
        ),
      })),
    }));

  const setSubnetNsg = (vnetId: string, subnetId: string, nsgId: string | null) =>
    setState((s) => ({
      ...s,
      vnets: s.vnets.map((v) =>
        v.id === vnetId
          ? {
              ...v,
              subnets: v.subnets.map((sub) =>
                sub.id === subnetId ? { ...sub, nsgId } : sub,
              ),
            }
          : v,
      ),
    }));

  return (
    <div className="flex flex-col gap-5">
      {/* Selector de ejercicio */}
      <div className="flex flex-wrap items-center gap-2">
        {EXERCISES.map((e) => (
          <button
            key={e.id}
            className="pill"
            onClick={() => changeExercise(e.id)}
            style={
              e.id === exerciseId
                ? { borderColor: "var(--accent-strong)", color: "var(--accent)" }
                : undefined
            }
          >
            {e.title_es}
          </button>
        ))}
        <button className="pill ml-auto" onClick={reset}>
          Reiniciar laboratorio
        </button>
      </div>

      {/* Enunciado del ejercicio */}
      <section className="surface p-5">
        <h1 className="text-lg font-bold">{exercise.title_es}</h1>
        <p className="muted mt-1 text-sm">{exercise.context_es}</p>
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {exercise.objectives_es.map((o) => (
            <li key={o} className="flex gap-2">
              <span style={{ color: "var(--accent)" }}>›</span>
              {o}
            </li>
          ))}
        </ul>
      </section>

      {/* Marco del portal */}
      <div className="portal">
        <div className="portal-topbar">
          <span className="portal-brand">Microsoft Azure</span>
          <span className="muted text-xs">Suscripción 1 · Azure Trainer</span>
          <input
            className="portal-search"
            placeholder="Buscar recursos, servicios y documentos (G + /)"
            readOnly
          />
        </div>

        <div className="portal-toolbar">
          <span className="muted text-xs">Crear:</span>
          <button className="pill" onClick={() => setBlade("rg")}>
            Resource Group
          </button>
          <button
            className="pill"
            onClick={() => setBlade("vnet")}
            disabled={state.resourceGroups.length === 0}
            title={
              state.resourceGroups.length === 0
                ? "Crea primero un Resource Group"
                : undefined
            }
          >
            Virtual Network
          </button>
          <button
            className="pill"
            onClick={() => setBlade("nsg")}
            disabled={state.resourceGroups.length === 0}
            title={
              state.resourceGroups.length === 0
                ? "Crea primero un Resource Group"
                : undefined
            }
          >
            Network Security Group
          </button>
        </div>

        <div className="portal-body">
          {/* Lienzo de recursos */}
          <div className="portal-canvas">
            {state.resourceGroups.length === 0 ? (
              <p className="muted text-sm">
                No hay recursos. Empieza creando un <strong>Resource Group</strong>.
              </p>
            ) : (
              state.resourceGroups.map((rg) => (
                <div key={rg.id} className="rg-card">
                  <div className="rg-head">
                    <div>
                      <div className="rg-name">{rg.name}</div>
                      <div className="muted text-xs">
                        Resource Group · {regionLabel(rg.region)}
                      </div>
                    </div>
                    <button className="icon-btn" onClick={() => removeRg(rg.id)} title="Eliminar">
                      ✕
                    </button>
                  </div>

                  {state.vnets
                    .filter((v) => v.rgId === rg.id)
                    .map((v) => (
                      <div key={v.id} className="res-card">
                        <div className="res-head">
                          <div>
                            <div className="res-name">🌐 {v.name}</div>
                            <div className="muted text-xs">
                              Virtual Network · {v.addressSpace}
                            </div>
                          </div>
                          <button className="icon-btn" onClick={() => removeVnet(v.id)} title="Eliminar">
                            ✕
                          </button>
                        </div>
                        <div className="subnet-list">
                          {v.subnets.map((sub) => (
                            <div key={sub.id} className="subnet-row">
                              <span className="mono">{sub.prefix}</span>
                              <span className="muted text-xs">{sub.name}</span>
                              <select
                                className="mini-select"
                                value={sub.nsgId ?? ""}
                                onChange={(e) =>
                                  setSubnetNsg(v.id, sub.id, e.target.value || null)
                                }
                              >
                                <option value="">NSG: ninguno</option>
                                {state.nsgs
                                  .filter((n) => n.rgId === rg.id)
                                  .map((n) => (
                                    <option key={n.id} value={n.id}>
                                      NSG: {n.name}
                                    </option>
                                  ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                  {state.nsgs
                    .filter((n) => n.rgId === rg.id)
                    .map((n) => (
                      <div key={n.id} className="res-card">
                        <div className="res-head">
                          <div>
                            <div className="res-name">🛡 {n.name}</div>
                            <div className="muted text-xs">
                              NSG · {n.rules.length} regla(s)
                            </div>
                          </div>
                          <button className="icon-btn" onClick={() => removeNsg(n.id)} title="Eliminar">
                            ✕
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {n.rules.map((r) => (
                            <span key={r.id} className="pill" style={{ fontSize: 11 }}>
                              {r.direction} {r.access} {r.protocol} :{r.destPort}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              ))
            )}
          </div>

          {/* Hoja de creación (blade) */}
          <div className="portal-blade">
            {blade === "rg" && (
              <RgForm
                onCancel={() => setBlade(null)}
                onCreate={(rg) => {
                  addRg(rg);
                  setBlade(null);
                }}
              />
            )}
            {blade === "vnet" && (
              <VnetForm
                groups={state.resourceGroups}
                onCancel={() => setBlade(null)}
                onCreate={(vnet) => {
                  addVnet(vnet);
                  setBlade(null);
                }}
              />
            )}
            {blade === "nsg" && (
              <NsgForm
                groups={state.resourceGroups}
                onCancel={() => setBlade(null)}
                onCreate={(nsg) => {
                  addNsg(nsg);
                  setBlade(null);
                }}
              />
            )}
            {blade === null && (
              <div className="muted text-sm">
                <p className="mb-3 font-semibold" style={{ color: "var(--text)" }}>
                  Objetivos del ejercicio
                </p>
                <ul className="flex flex-col gap-2">
                  {live.results.map((r) => (
                    <li key={r.id} className="check-item" data-state={r.passed ? "ok" : "pending"}>
                      <span className="check-mark">{r.passed ? "✓" : "○"}</span>
                      <span>
                        {r.label_es}
                        {!r.passed && (
                          <span className="muted block text-xs">{r.hint_es}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  className="btn btn-primary mt-4 w-full"
                  onClick={() => setResult(validate(state, exercise))}
                >
                  Validar diseño
                </button>

                {result && (
                  <div
                    className="mt-3 rounded-lg border p-3 text-sm"
                    style={{
                      borderColor: result.complete ? "var(--ok)" : "var(--warn)",
                      color: result.complete ? "var(--ok)" : "var(--warn)",
                    }}
                  >
                    {result.complete
                      ? `¡Diseño correcto! ${result.passed}/${result.total} comprobaciones superadas.`
                      : `${result.passed}/${result.total} comprobaciones superadas. Revisa los puntos pendientes.`}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ Formularios ============================ */

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="muted text-xs">{label}</span>
      {children}
    </label>
  );
}

function RgForm({
  onCreate,
  onCancel,
}: {
  onCreate: (rg: Omit<ResourceGroup, "id">) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("rg-net-lab");
  const [region, setRegion] = useState<Region>("eastus");

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-semibold">Crear Resource Group</h2>
      <Field label="Nombre">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Región">
        <RegionSelect value={region} onChange={setRegion} />
      </Field>
      <FormActions
        disabled={!name.trim()}
        onCancel={onCancel}
        onSubmit={() => onCreate({ name: name.trim(), region })}
      />
    </div>
  );
}

function VnetForm({
  groups,
  onCreate,
  onCancel,
}: {
  groups: ResourceGroup[];
  onCreate: (vnet: Omit<VNet, "id">) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("vnet-lab");
  const [rgId, setRgId] = useState(groups[0]?.id ?? "");
  const [region, setRegion] = useState<Region>("eastus");
  const [addressSpace, setAddressSpace] = useState("10.0.0.0/16");
  const [subnets, setSubnets] = useState<{ name: string; prefix: string }[]>([
    { name: "frontend", prefix: "10.0.0.0/24" },
  ]);

  const addSubnet = () =>
    setSubnets((s) => [...s, { name: `subnet-${s.length + 1}`, prefix: "" }]);

  const updateSubnet = (i: number, patch: Partial<{ name: string; prefix: string }>) =>
    setSubnets((s) => s.map((sub, idx) => (idx === i ? { ...sub, ...patch } : sub)));

  const removeSubnet = (i: number) =>
    setSubnets((s) => s.filter((_, idx) => idx !== i));

  const valid =
    name.trim() &&
    rgId &&
    addressSpace.trim() &&
    subnets.every((s) => s.name.trim() && s.prefix.trim());

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-semibold">Crear Virtual Network</h2>
      <Field label="Nombre">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Resource Group">
        <select className="input" value={rgId} onChange={(e) => setRgId(e.target.value)}>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Región">
        <RegionSelect value={region} onChange={setRegion} />
      </Field>
      <Field label="Espacio de direcciones (CIDR)">
        <input
          className="input mono"
          value={addressSpace}
          onChange={(e) => setAddressSpace(e.target.value)}
          placeholder="10.0.0.0/16"
        />
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="muted text-xs">Subredes</span>
          <button className="pill" onClick={addSubnet}>
            + Agregar
          </button>
        </div>
        {subnets.map((sub, i) => (
          <div key={i} className="flex gap-2">
            <input
              className="input"
              value={sub.name}
              onChange={(e) => updateSubnet(i, { name: e.target.value })}
              placeholder="nombre"
            />
            <input
              className="input mono"
              value={sub.prefix}
              onChange={(e) => updateSubnet(i, { prefix: e.target.value })}
              placeholder="10.0.0.0/24"
            />
            <button className="icon-btn" onClick={() => removeSubnet(i)} title="Quitar">
              ✕
            </button>
          </div>
        ))}
      </div>

      <FormActions
        disabled={!valid}
        onCancel={onCancel}
        onSubmit={() =>
          onCreate({
            name: name.trim(),
            rgId,
            region,
            addressSpace: addressSpace.trim(),
            subnets: subnets.map((s) => ({
              id: uid(),
              name: s.name.trim(),
              prefix: s.prefix.trim(),
              nsgId: null,
            })) as Subnet[],
          })
        }
      />
    </div>
  );
}

const EMPTY_RULE = (): NsgRule => ({
  id: uid(),
  name: "deny-ssh",
  priority: 100,
  direction: "Inbound",
  access: "Deny",
  protocol: "Tcp",
  destPort: "22",
  source: "*",
  destination: "*",
});

function NsgForm({
  groups,
  onCreate,
  onCancel,
}: {
  groups: ResourceGroup[];
  onCreate: (nsg: Omit<Nsg, "id">) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("nsg-frontend");
  const [rgId, setRgId] = useState(groups[0]?.id ?? "");
  const [region, setRegion] = useState<Region>("eastus");
  const [rules, setRules] = useState<NsgRule[]>([EMPTY_RULE()]);

  const updateRule = (i: number, patch: Partial<NsgRule>) =>
    setRules((r) => r.map((rule, idx) => (idx === i ? { ...rule, ...patch } : rule)));

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-semibold">Crear Network Security Group</h2>
      <Field label="Nombre">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Resource Group">
        <select className="input" value={rgId} onChange={(e) => setRgId(e.target.value)}>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Región">
        <RegionSelect value={region} onChange={setRegion} />
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="muted text-xs">Reglas de seguridad</span>
          <button className="pill" onClick={() => setRules((r) => [...r, EMPTY_RULE()])}>
            + Regla
          </button>
        </div>
        {rules.map((rule, i) => (
          <div key={rule.id} className="rule-box">
            <input
              className="input"
              value={rule.name}
              onChange={(e) => updateRule(i, { name: e.target.value })}
              placeholder="nombre de la regla"
            />
            <div className="rule-grid">
              <Field label="Dirección">
                <select
                  className="input"
                  value={rule.direction}
                  onChange={(e) =>
                    updateRule(i, { direction: e.target.value as RuleDirection })
                  }
                >
                  <option value="Inbound">Inbound</option>
                  <option value="Outbound">Outbound</option>
                </select>
              </Field>
              <Field label="Acción">
                <select
                  className="input"
                  value={rule.access}
                  onChange={(e) => updateRule(i, { access: e.target.value as RuleAccess })}
                >
                  <option value="Allow">Allow</option>
                  <option value="Deny">Deny</option>
                </select>
              </Field>
              <Field label="Protocolo">
                <select
                  className="input"
                  value={rule.protocol}
                  onChange={(e) =>
                    updateRule(i, { protocol: e.target.value as RuleProtocol })
                  }
                >
                  <option value="Tcp">Tcp</option>
                  <option value="Udp">Udp</option>
                  <option value="Any">Any</option>
                </select>
              </Field>
              <Field label="Puerto destino">
                <input
                  className="input mono"
                  value={rule.destPort}
                  onChange={(e) => updateRule(i, { destPort: e.target.value })}
                  placeholder="22"
                />
              </Field>
              <Field label="Prioridad">
                <input
                  className="input mono"
                  type="number"
                  value={rule.priority}
                  onChange={(e) => updateRule(i, { priority: Number(e.target.value) })}
                />
              </Field>
              <Field label="Origen">
                <input
                  className="input mono"
                  value={rule.source}
                  onChange={(e) => updateRule(i, { source: e.target.value })}
                  placeholder="* / Internet"
                />
              </Field>
            </div>
          </div>
        ))}
      </div>

      <FormActions
        disabled={!name.trim() || !rgId}
        onCancel={onCancel}
        onSubmit={() => onCreate({ name: name.trim(), rgId, region, rules })}
      />
    </div>
  );
}

function RegionSelect({
  value,
  onChange,
}: {
  value: Region;
  onChange: (r: Region) => void;
}) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value as Region)}>
      {REGIONS.map((r) => (
        <option key={r.value} value={r.value}>
          {r.label}
        </option>
      ))}
    </select>
  );
}

function FormActions({
  disabled,
  onSubmit,
  onCancel,
}: {
  disabled: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mt-1 flex gap-2">
      <button className="btn btn-primary flex-1" disabled={disabled} onClick={onSubmit}>
        Crear
      </button>
      <button className="btn" onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}

function regionLabel(region: Region): string {
  return REGIONS.find((r) => r.value === region)?.label ?? region;
}
