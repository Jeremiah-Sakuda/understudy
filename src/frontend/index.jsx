import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Checkbox,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Label,
  Link,
  LoadingButton,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Pressable,
  RadioGroup,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Toggle,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const LANES = ['code', 'incidents', 'docs'];
const LANE_LABELS = { code: 'Code', incidents: 'Incidents', docs: 'Docs' };
const LANE_HINTS = {
  code: 'Authored or reviewed a pull request',
  incidents: 'Handled an incident or wrote its review',
  docs: 'Created or edited a page',
};
const STATE_APPEARANCE = { none: 'removed', single: 'moved', held: 'success' };

const TAB = { map: 0, whatIf: 1, plan: 2, settings: 3 };

async function call(name, payload) {
  const res = await invoke(name, payload);
  if (res?.error) throw new Error(res.error);
  return res;
}

const countLabel = (n) => (n === 0 ? 'Nobody' : n === 1 ? '1 person' : `${n} people`);
const laneName = (lane) => LANE_LABELS[lane].toLowerCase();
const dateLabel = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const stateOf = (n) => (n <= 0 ? 'none' : n === 1 ? 'single' : 'held');

function CountLozenge({ count, bold }) {
  return (
    <Lozenge appearance={STATE_APPEARANCE[stateOf(count)]} isBold={bold}>
      {countLabel(count)}
    </Lozenge>
  );
}

const cellButton = xcss({
  backgroundColor: 'color.background.neutral.subtle',
  borderRadius: 'border.radius',
  padding: 'space.050',
  ':hover': { backgroundColor: 'color.background.neutral.subtle.hovered' },
});

function ErrorMessage({ error }) {
  if (!error) return null;
  return (
    <SectionMessage appearance="error" title="That didn't work">
      <Text>{error}</Text>
    </SectionMessage>
  );
}

// ---------------------------------------------------------------- coverage map

function CoverageMap({ overview, onOpenCell }) {
  const head = {
    cells: [
      { key: 'service', content: 'Service', isSortable: true },
      ...LANES.map((l) => ({ key: l, content: LANE_LABELS[l] })),
      { key: 'coverage', content: 'Coverage', isSortable: true },
    ],
  };
  const rows = overview.services.map((s) => ({
    key: s.id,
    cells: [
      { key: 'service', content: <Text weight="semibold">{s.name}</Text> },
      ...LANES.map((lane) => ({
        key: lane,
        content: (
          <Pressable xcss={cellButton} onClick={() => onOpenCell(s, lane)}>
            <CountLozenge count={s.lanes[lane].count} />
          </Pressable>
        ),
      })),
      { key: 'coverage', content: <CountLozenge count={s.coverage} bold /> },
    ],
  }));
  return <DynamicTable caption="Who could step in, by service" head={head} rows={rows} />;
}

function EvidenceModal({ cell, onClose }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    call('getEvidence', { serviceId: cell.service.id, lane: cell.lane })
      .then((data) => setState({ data }))
      .catch((err) => setState({ error: err.message }));
  }, [cell]);

  const rows = (state.data?.items ?? []).map((item) => ({
    key: `${item.type}-${item.id}`,
    cells: [
      { key: 'item', content: item.url ? <Link href={item.url} openNewTab>{item.title}</Link> : <Text>{item.title}</Text> },
      { key: 'people', content: <Text>{item.people.map((p) => `${p.name} (${p.roles.join(', ').toLowerCase()})`).join('; ')}</Text> },
      { key: 'when', content: <Text>{dateLabel(item.latestAt)}</Text> },
    ],
  }));

  return (
    <ModalTransition>
      <Modal onClose={onClose} width="large">
        <ModalHeader>
          <ModalTitle>
            {cell.service.name}: {laneName(cell.lane)}
          </ModalTitle>
        </ModalHeader>
        <ModalBody>
          <Stack space="space.200">
            <Text>
              {countLabel(cell.service.lanes[cell.lane].count)} could step in here. This is the work behind that count,
              newest first. {LANE_HINTS[cell.lane]} in the last few months counts most.
            </Text>
            {state.loading && <Spinner label="Loading the work behind this count" />}
            <ErrorMessage error={state.error} />
            {state.data && !rows.length && <Text>No recent work in this lane. Assign a handover to give someone their first exposure.</Text>}
            {rows.length > 0 && (
              <DynamicTable
                head={{ cells: [{ key: 'item', content: 'Work' }, { key: 'people', content: 'People' }, { key: 'when', content: 'Last touched' }] }}
                rows={rows}
                rowsPerPage={10}
              />
            )}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button appearance="primary" onClick={onClose}>
            Close
          </Button>
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
}

function ChangeSummary({ delta, services }) {
  if (!delta?.changes?.length) return null;
  const name = (id) => services.find((s) => s.id === id)?.name ?? id;
  const rising = delta.changes.filter((c) => c.to > c.from);
  return (
    <SectionMessage appearance={rising.length === delta.changes.length ? 'success' : 'information'} title={`Changes since ${dateLabel(delta.since)}`}>
      <Stack space="space.050">
        {delta.changes.map((c) => (
          <Text key={`${c.serviceId}-${c.lane}`}>
            {name(c.serviceId)} {laneName(c.lane)}: {countLabel(c.from).toLowerCase()} to {countLabel(c.to).toLowerCase()}
          </Text>
        ))}
      </Stack>
    </SectionMessage>
  );
}

function SourceNote({ overview }) {
  const p = overview.provenance ?? {};
  const from = (lane) =>
    ({ graph: 'Teamwork Graph', bundled: 'the sample bundled with the app', jira: 'Jira incidents', none: 'nowhere yet' })[p[lane]] ?? 'nowhere yet';
  return (
    <Text>
      Code from {from('code')}. Incidents from {from('incidents')}. Docs from {from('docs')}.
      {overview.syncedAt ? ` Last read ${dateLabel(overview.syncedAt)}.` : ''}
    </Text>
  );
}

function MyLanes({ mine }) {
  if (!mine) return null;
  if (!mine.holds.length) return <Text>You don't count as an understudy on any lane yet.</Text>;
  return (
    <SectionMessage appearance="information" title="Your lanes (only you see this)">
      <Text>
        You count as an understudy on {mine.holds.length} {mine.holds.length === 1 ? 'lane' : 'lanes'}.
        {mine.gaps.length
          ? ` If you stepped away, ${mine.gaps.map((g) => `${g.serviceName} ${laneName(g.lane)}`).join(', ')} would fall to one or nobody.`
          : ' If you stepped away, every lane would still have at least two people.'}
      </Text>
    </SectionMessage>
  );
}

// ---------------------------------------------------------------- what-if

function WhatIf({ overview, selected, onSelect, result, loading, error, onPlan }) {
  if (!overview.whatIfEnabled) {
    return (
      <SectionMessage appearance="information" title="What-if is off">
        <Text>A Jira admin turned off what-if on this site. The coverage map and handover plan still work.</Text>
      </SectionMessage>
    );
  }
  const options = overview.people.map((p) => ({ label: p.role ? `${p.name}, ${p.role}` : p.name, value: p.id }));
  const value = options.find((o) => o.value === selected) ?? null;
  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Label labelFor="whatif-person">Who might step away?</Label>
        <Select inputId="whatif-person" options={options} value={value} placeholder="Choose a person" onChange={(o) => onSelect(o?.value ?? null)} />
        <Text>Understudy redraws the map without them. Nothing is saved and nobody is notified.</Text>
      </Stack>
      {loading && <Spinner label="Redrawing coverage" />}
      <ErrorMessage error={error} />
      {result && <WhatIfResult result={result} onPlan={onPlan} />}
    </Stack>
  );
}

function WhatIfResult({ result, onPlan }) {
  const gapRows = result.gaps.map((g) => ({
    key: `${g.serviceId}-${g.lane}`,
    cells: [
      { key: 'service', content: <Text weight="semibold">{g.serviceName}</Text> },
      { key: 'lane', content: <Text>{LANE_LABELS[g.lane]}</Text> },
      { key: 'now', content: <CountLozenge count={g.before} /> },
      { key: 'after', content: <CountLozenge count={g.after} bold /> },
    ],
  }));
  return (
    <Stack space="space.300">
      <Heading size="medium">Without {result.personName}</Heading>
      {!result.gaps.length ? (
        <Text>No lane falls to one person or nobody. {result.personName}'s work is already shared.</Text>
      ) : (
        <>
          <Text>
            {result.gaps.length} {result.gaps.length === 1 ? 'lane falls' : 'lanes fall'} to one person or nobody.
          </Text>
          <DynamicTable
            head={{
              cells: [
                { key: 'service', content: 'Service' },
                { key: 'lane', content: 'Lane' },
                { key: 'now', content: 'Today' },
                { key: 'after', content: `Without ${result.personName.split(' ')[0]}` },
              ],
            }}
            rows={gapRows}
          />
        </>
      )}
      {result.soleEditorPages.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Pages only {result.personName.split(' ')[0]} has edited</Heading>
          {result.soleEditorPages.map((p) => (
            <Text key={p.id}>{p.url ? <Link href={p.url} openNewTab>{p.title}</Link> : p.title}</Text>
          ))}
        </Stack>
      )}
      {result.gaps.length > 0 && (
        <Inline>
          <Button appearance="primary" onClick={onPlan}>
            Plan the handover
          </Button>
        </Inline>
      )}
    </Stack>
  );
}

// ---------------------------------------------------------------- handover plan

function HandoverPlan({ overview, personId, personName, projects, onCreated, onClearPerson }) {
  const [plan, setPlan] = useState(null);
  const [checked, setChecked] = useState({});
  const [projectKey, setProjectKey] = useState(overview.projectKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const load = useCallback(() => {
    setPlan(null);
    setError(null);
    call('getPlan', personId ? { personId } : {})
      .then((res) => {
        setPlan(res.plan);
        setChecked(Object.fromEntries(res.plan.filter((p) => !p.pendingIssueKey && p.candidate).map((p) => [p.id, true])));
      })
      .catch((err) => setError(err.message));
  }, [personId]);
  useEffect(load, [load]);

  const chosen = Object.keys(checked).filter((k) => checked[k]);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await call('createHandovers', { proposalIds: chosen, personId, projectKey });
      setResult(res);
      onCreated();
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const projectOptions = projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }));
  const rows = (plan ?? []).map((p) => ({
    key: p.id,
    cells: [
      {
        key: 'pick',
        content: p.pendingIssueKey ? (
          <Lozenge appearance="inprogress">{p.pendingIssueKey}</Lozenge>
        ) : (
          <Checkbox
            isChecked={Boolean(checked[p.id])}
            isDisabled={!p.candidate}
            label=""
            onChange={() => setChecked((c) => ({ ...c, [p.id]: !c[p.id] }))}
          />
        ),
      },
      {
        key: 'gap',
        content: (
          <Stack space="space.050">
            <Text weight="semibold">
              {p.serviceName} {laneName(p.lane)}
            </Text>
            <CountLozenge count={p.after} />
          </Stack>
        ),
      },
      {
        key: 'task',
        content: (
          <Stack space="space.050">
            <Text weight="semibold">{p.task.title}</Text>
            <Text>{p.task.detail}</Text>
          </Stack>
        ),
      },
      {
        key: 'who',
        content: (
          <Stack space="space.050">
            <Text>{p.candidate ? p.candidate.name : 'No one yet'}</Text>
            {p.mentor && <Text>with {p.mentor.name}</Text>}
          </Stack>
        ),
      },
    ],
  }));

  return (
    <Stack space="space.300">
      {personId ? (
        <Inline space="space.100" alignBlock="center">
          <Heading size="medium">Handover for {personName}</Heading>
          <Button appearance="subtle" onClick={onClearPerson}>
            Show current gaps instead
          </Button>
        </Inline>
      ) : (
        <Heading size="medium">Current gaps</Heading>
      )}
      <Text>
        Each task gives one person real exposure to a lane. When its work item is done, Understudy counts it and updates coverage.
      </Text>
      <ErrorMessage error={error} />
      {!plan && !error && <Spinner label="Building the plan" />}
      {plan && !plan.length && (
        <EmptyState
          header={personId ? `${personName} leaves no gaps` : 'Every lane has at least two people'}
          description="Nothing to hand over right now. Try a what-if to check one person's areas."
        />
      )}
      {plan && plan.length > 0 && (
        <>
          <DynamicTable
            head={{
              cells: [
                { key: 'pick', content: '' },
                { key: 'gap', content: 'Gap' },
                { key: 'task', content: 'Task' },
                { key: 'who', content: 'Understudy' },
              ],
            }}
            rows={rows}
          />
          <Stack space="space.100">
            <Label labelFor="plan-project">Jira space for the work items</Label>
            <Select
              inputId="plan-project"
              options={projectOptions}
              value={projectOptions.find((o) => o.value === projectKey) ?? null}
              placeholder="Choose a space"
              onChange={(o) => setProjectKey(o?.value ?? null)}
            />
          </Stack>
          <Inline>
            <LoadingButton appearance="primary" isLoading={busy} isDisabled={!chosen.length || !projectKey} onClick={create}>
              {chosen.length === 1 ? 'Create 1 work item' : `Create ${chosen.length} work items`}
            </LoadingButton>
          </Inline>
        </>
      )}
      {result && (
        <SectionMessage appearance={result.failed.length ? 'warning' : 'success'} title={`Created ${result.created.length} work ${result.created.length === 1 ? 'item' : 'items'}`}>
          <Stack space="space.050">
            {result.created.length > 0 && <Text>{result.created.map((c) => c.issueKey).join(', ')}</Text>}
            {result.failed.map((f) => (
              <Text key={f.proposalId}>
                {f.proposalId}: {f.error}
              </Text>
            ))}
          </Stack>
        </SectionMessage>
      )}
      <HandoverList handovers={overview.handovers} services={overview.services} />
    </Stack>
  );
}

function HandoverList({ handovers, services }) {
  if (!handovers?.length) return null;
  const name = (id) => services.find((s) => s.id === id)?.name ?? id;
  const rows = handovers.map((h) => ({
    key: h.issueKey,
    cells: [
      { key: 'key', content: <Text>{h.issueKey}</Text> },
      { key: 'gap', content: <Text>{`${name(h.serviceId)} ${laneName(h.lane)}`}</Text> },
      { key: 'who', content: <Text>{h.personName}</Text> },
      { key: 'status', content: h.closedAt ? <Lozenge appearance="success">Done {dateLabel(h.closedAt)}</Lozenge> : <Lozenge appearance="inprogress">Open</Lozenge> },
    ],
  }));
  return (
    <Stack space="space.100">
      <Heading size="small">Handover work items</Heading>
      <DynamicTable
        head={{ cells: [{ key: 'key', content: 'Work item' }, { key: 'gap', content: 'Lane' }, { key: 'who', content: 'Understudy' }, { key: 'status', content: 'Status' }] }}
        rows={rows}
        rowsPerPage={10}
      />
    </Stack>
  );
}

// ---------------------------------------------------------------- settings

const SERVICE_MAP_EXAMPLE = JSON.stringify(
  [{ id: 'payments-api', name: 'payments-api', repos: ['acme/payments-api'], incidentJql: 'project = OPS AND issuetype = Incident AND component = payments-api', confluenceSpaces: ['PAY'] }],
  null,
  2,
);

function Settings({ onChanged }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [mapText, setMapText] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshResult, setRefreshResult] = useState(null);

  const load = useCallback(() => {
    call('getSettings')
      .then((v) => {
        setView(v);
        setMapText(v.settings.serviceMap ? JSON.stringify(v.settings.serviceMap, null, 2) : '');
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  const save = async (patch) => {
    setSaving(true);
    setError(null);
    try {
      await call('updateSettings', patch);
      load();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      setRefreshResult(await call('refresh'));
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  if (!view) return error ? <ErrorMessage error={error} /> : <Spinner label="Loading settings" />;
  const { settings, isAdmin, projects, queries, ingest } = view;
  const projectOptions = projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }));

  return (
    <Stack space="space.400">
      <ErrorMessage error={error} />

      <Stack space="space.100">
        <Heading size="small">Handover work items</Heading>
        <Label labelFor="settings-project">Default Jira space</Label>
        <Select
          inputId="settings-project"
          options={projectOptions}
          value={projectOptions.find((o) => o.value === settings.projectKey) ?? null}
          placeholder="Choose a space"
          onChange={(o) => save({ projectKey: o?.value ?? null })}
        />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Data</Heading>
        <RadioGroup
          name="mode"
          isDisabled={!isAdmin || saving}
          value={settings.mode}
          options={[
            { name: 'mode', value: 'sample', label: 'Sample company: Fernhill Payments, a fictional team' },
            { name: 'mode', value: 'live', label: "This site's own data" },
          ]}
          onChange={(e) => save({ mode: e.target.value })}
        />
        {!isAdmin && <Text>Only a Jira admin can switch data or what-if.</Text>}
      </Stack>

      {settings.mode === 'live' && (
        <Stack space="space.100">
          <Heading size="small">Service map</Heading>
          <Text>
            List each service with the repositories, the JQL that finds its incidents, and the Confluence spaces that document it.
          </Text>
          <TextArea
            isMonospaced
            minimumRows={8}
            isDisabled={!isAdmin}
            value={mapText}
            placeholder={SERVICE_MAP_EXAMPLE}
            onChange={(e) => setMapText(e.target.value)}
          />
          <Inline>
            <LoadingButton isLoading={saving} isDisabled={!isAdmin} onClick={() => save({ serviceMap: mapText || '[]' })}>
              Save service map
            </LoadingButton>
          </Inline>
        </Stack>
      )}

      <Stack space="space.100">
        <Heading size="small">Privacy</Heading>
        <Toggle
          id="whatif-toggle"
          label="Allow what-if"
          isChecked={settings.whatIfEnabled}
          isDisabled={!isAdmin || saving}
          onChange={() => save({ whatIfEnabled: !settings.whatIfEnabled })}
        />
        <Text>
          The map shows counts, never a ranking of people. What-if names one person at a time and saves nothing. Turn it off to
          hide it for everyone on this site.
        </Text>
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Sources</Heading>
        {settings.mode === 'sample' && (
          <Text>
            Sample connector:{' '}
            {!ingest
              ? 'not connected. Connect "Fernhill sample" under Atlassian Administration, Apps, Connected apps, Understudy, Connections.'
              : `${ingest.state}, ${ingest.objects.accepted} objects and ${ingest.users.accepted} people loaded ${dateLabel(ingest.finishedAt ?? ingest.startedAt)}.`}
          </Text>
        )}
        {ingest?.errors?.length > 0 && (
          <SectionMessage appearance="warning" title="Some sample objects were not accepted">
            <Stack space="space.050">
              {ingest.errors.slice(0, 5).map((e, i) => (
                <Text key={i}>{e}</Text>
              ))}
            </Stack>
          </SectionMessage>
        )}
        <Text>Teamwork Graph queries ready: {queries.length ? queries.join(', ') : 'none yet'}.</Text>
        <Inline>
          <LoadingButton isLoading={refreshing} onClick={refresh}>
            Read data again
          </LoadingButton>
        </Inline>
        {refreshResult && (
          <Stack space="space.050">
            <Text>{refreshResult.synced ? `Read at ${new Date(refreshResult.syncedAt).toLocaleTimeString()}.` : `Not read: ${refreshResult.reason}.`}</Text>
            {(refreshResult.reports ?? []).map((r) => (
              <Text key={r.name}>
                {r.name}: {r.error ? r.error : `${r.rows} rows${r.complete ? '' : ', more next time'}`}
              </Text>
            ))}
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}

// ---------------------------------------------------------------- app

function Header({ overview, onRefresh, refreshing }) {
  return (
    <Stack space="space.100">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="large">Understudy</Heading>
        <LoadingButton appearance="subtle" isLoading={refreshing} onClick={onRefresh}>
          Refresh
        </LoadingButton>
      </Inline>
      <Text>Know who steps in before someone steps away.</Text>
      {overview?.mode === 'sample' && (
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance="new">Sample data</Lozenge>
          <Text>{overview.company}, a fictional payments team. Switch to your own data in Settings.</Text>
        </Inline>
      )}
    </Stack>
  );
}

function App() {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState(TAB.map);
  const [cell, setCell] = useState(null);
  const [projects, setProjects] = useState([]);

  const [person, setPerson] = useState(null);
  const [whatIf, setWhatIf] = useState({ result: null, loading: false, error: null });

  const loadOverview = useCallback(async (refresh = false) => {
    try {
      setOverview(await call('getOverview', { refresh }));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    call('getSettings')
      .then((v) => setProjects(v.projects))
      .catch(() => setProjects([]));
  }, [loadOverview]);

  const refresh = async () => {
    setRefreshing(true);
    await loadOverview(true);
    if (person) await runWhatIf(person);
    setRefreshing(false);
  };

  const runWhatIf = async (personId) => {
    setPerson(personId);
    if (!personId) return setWhatIf({ result: null, loading: false, error: null });
    setWhatIf({ result: null, loading: true, error: null });
    try {
      setWhatIf({ result: await call('whatIf', { personId }), loading: false, error: null });
    } catch (err) {
      setWhatIf({ result: null, loading: false, error: err.message });
    }
  };

  const personName = useMemo(() => overview?.people.find((p) => p.id === person)?.name ?? null, [overview, person]);

  if (!overview) {
    return error ? (
      <Box padding="space.300">
        <ErrorMessage error={error} />
        <Button onClick={() => loadOverview()}>Try again</Button>
      </Box>
    ) : (
      <Box padding="space.300">
        <Spinner label="Counting who could step in" size="large" />
      </Box>
    );
  }

  const noServices = !overview.services.length;

  return (
    <Box padding="space.300">
      <Stack space="space.300">
        <Header overview={overview} onRefresh={refresh} refreshing={refreshing} />
        <ErrorMessage error={error} />
        <Tabs id="understudy-tabs" selected={tab} onChange={(i) => setTab(i)}>
          <TabList>
            <Tab>Coverage</Tab>
            <Tab>What if</Tab>
            <Tab>Handover plan</Tab>
            <Tab>Settings</Tab>
          </TabList>
          <TabPanel>
            <Box paddingBlock="space.200">
              {noServices ? (
                <EmptyState
                  header="Map your services to start"
                  description="Tell Understudy which repositories, incident queries and Confluence spaces belong to each service."
                  primaryAction={
                    <Button appearance="primary" onClick={() => setTab(TAB.settings)}>
                      Open settings
                    </Button>
                  }
                />
              ) : (
                <Stack space="space.200">
                  <ChangeSummary delta={overview.delta} services={overview.services} />
                  <MyLanes mine={overview.mine} />
                  <CoverageMap overview={overview} onOpenCell={(service, lane) => setCell({ service, lane })} />
                  <Text>
                    Someone counts as an understudy in a lane once they have about two pieces of recent work there and at least a
                    quarter of the most active person's. A service's coverage is its weakest lane. Select a cell to see the work
                    behind it.
                  </Text>
                  <SourceNote overview={overview} />
                </Stack>
              )}
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <WhatIf
                overview={overview}
                selected={person}
                onSelect={runWhatIf}
                result={whatIf.result}
                loading={whatIf.loading}
                error={whatIf.error}
                onPlan={() => setTab(TAB.plan)}
              />
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <HandoverPlan
                key={person ?? 'current'}
                overview={overview}
                personId={overview.whatIfEnabled ? person : null}
                personName={personName}
                projects={projects}
                onCreated={() => loadOverview()}
                onClearPerson={() => runWhatIf(null)}
              />
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <Settings onChanged={() => loadOverview()} />
            </Box>
          </TabPanel>
        </Tabs>
      </Stack>
      {cell && <EvidenceModal cell={cell} onClose={() => setCell(null)} />}
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
