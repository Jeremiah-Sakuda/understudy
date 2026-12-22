import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Checkbox,
  DatePicker,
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
const REASONS = ['Holiday', 'Parental leave', 'Sick leave', 'Leaving the team', 'Other'].map((r) => ({ label: r, value: r }));
const DEMO_PERSON = 'fh-maya';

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
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const issueLink = (key) => (
  <Link key={key} href={`/browse/${key}`} openNewTab>
    {key}
  </Link>
);

/** "1 person + 1 in practice": people with real work first, practice said separately. */
const laneLabel = (count, practice = 0) =>
  !practice ? countLabel(count) : count === practice ? `${practice} in practice` : `${countLabel(count - practice)} + ${practice} in practice`;

/** Color and count come from real work only; people in practice are shown beside it, never as green. */
function CountLozenge({ count, practice = 0, bold }) {
  const real = count - practice;
  const lozenge = (
    <Lozenge appearance={STATE_APPEARANCE[count > 0 ? stateOf(Math.max(1, real)) : 'none']} isBold={bold}>
      {practice && !real ? laneLabel(count, practice) : countLabel(real)}
    </Lozenge>
  );
  if (!practice || !real) return lozenge;
  return (
    <Inline space="space.075" alignBlock="center">
      {lozenge}
      <Text weight="medium">+ {practice} in practice</Text>
    </Inline>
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

/** Riskiest first: lowest coverage, then fewest people across all lanes. */
const byRisk = (a, b) =>
  a.coverage - b.coverage ||
  LANES.reduce((n, l) => n + a.lanes[l].sure, 0) - LANES.reduce((n, l) => n + b.lanes[l].sure, 0) ||
  a.name.localeCompare(b.name);

const SEVERITY = { incidents: 0, code: 1, docs: 2 };
const RISK_TEXT = {
  incidents: ['nobody could take an incident', 'only one person could take an incident'],
  code: ['nobody knows the code', 'only one person knows the code'],
  docs: ['nobody keeps the docs current', 'only one person keeps the docs current'],
};

/** The worst lanes in words: "payments-api: only one person could take an incident". */
function topRisks(services, limit = 4) {
  return services
    .flatMap((s) => LANES.filter((l) => !s.lanes[l].noData && s.lanes[l].sure <= 1).map((l) => ({ s, l, n: s.lanes[l].sure, practice: s.lanes[l].practiceCount })))
    .sort((a, b) => a.n - b.n || SEVERITY[a.l] - SEVERITY[b.l] || a.s.name.localeCompare(b.s.name))
    .slice(0, limit)
    .map(({ s, l, n, practice }) => `${s.name}: ${RISK_TEXT[l][n]}${practice ? ` (${practice} in practice)` : ''}`);
}

function Headline({ services }) {
  const cells = services.flatMap((s) => LANES.filter((l) => !s.lanes[l].noData).map((l) => s.lanes[l].sure));
  const blank = LANES.filter((l) => services.some((s) => s.lanes[l].noData)).map(laneName);
  const none = cells.filter((n) => n === 0).length;
  const single = cells.filter((n) => n === 1).length;
  const atRisk = services.filter((s) => s.coverage <= 1 && !s.noData).length;
  if (!cells.length) {
    return (
      <SectionMessage appearance="information" title="No work read yet">
        <Text>Choose Read latest data. If this stays empty, check the repositories, incident queries and spaces in Settings.</Text>
      </SectionMessage>
    );
  }
  const blankNote = blank.length ? (
    <Text>
      No data for {blank.join(' or ')} was found on this site, so {blank.length === 1 ? "that lane isn't" : "those lanes aren't"} counted. Check the
      service map in Settings if you expected some.
    </Text>
  ) : null;
  if (!none && !single) {
    return (
      <SectionMessage appearance="success" title={`Every lane${blank.length ? ' with data' : ''} has at least two people who could step in`}>
        <Stack space="space.100">
          <Text>Nothing rests on one person right now. Plan an absence to check a specific person's areas.</Text>
          {blankNote}
        </Stack>
      </SectionMessage>
    );
  }
  return (
    <SectionMessage appearance={none ? 'warning' : 'information'} title={`${plural(atRisk, 'service rests', 'services rest')} on one person or nobody`}>
      <Stack space="space.100">
        <Text>
          {none ? `${plural(none, 'lane has', 'lanes have')} nobody who could step in. ` : ''}
          {single ? `${plural(single, 'lane rests', 'lanes rest')} on one person. ` : ''}
          The riskiest are at the top. Select a count to see the work behind it.
        </Text>
        <Stack space="space.050">
          {topRisks(services).map((line) => (
            <Text key={line}>• {line}</Text>
          ))}
        </Stack>
        {blankNote}
      </Stack>
    </SectionMessage>
  );
}

function LaneCell({ service, lane, onOpen }) {
  const l = service.lanes[lane];
  if (l.noData) return <Lozenge>No data</Lozenge>;
  return (
    <Pressable xcss={cellButton} onClick={() => onOpen(service, lane)}>
      <Inline space="space.075" alignBlock="center">
        <CountLozenge count={l.count} practice={l.practiceCount} />
        <Text size="small" color="color.text.subtle">
          ›
        </Text>
      </Inline>
    </Pressable>
  );
}

function CoverageMap({ overview, onOpenCell }) {
  const head = {
    cells: [
      { key: 'service', content: 'Service', isSortable: true },
      ...LANES.map((l) => ({ key: l, content: LANE_LABELS[l] })),
      { key: 'coverage', content: 'Weakest lane', isSortable: true },
    ],
  };
  const rows = [...overview.services].sort(byRisk).map((s, i) => ({
    key: s.id,
    cells: [
      { key: s.name, content: <Text weight="semibold">{s.name}</Text> },
      ...LANES.map((lane) => ({ key: `${lane}-${s.lanes[lane].count}-${s.lanes[lane].practiceCount}`, content: <LaneCell service={s} lane={lane} onOpen={onOpenCell} /> })),
      // DynamicTable sorts by cell key: coverage first, then the risk order above.
      { key: s.coverage * 100 + i, content: s.noData ? <Lozenge>No data</Lozenge> : <CountLozenge count={s.coverage} bold /> },
    ],
  }));
  return <DynamicTable caption="Who could step in, by service" head={head} rows={rows} defaultSortKey="coverage" defaultSortOrder="ASC" />;
}

function Legend() {
  return (
    <Inline space="space.150" alignBlock="center" shouldWrap>
      <CountLozenge count={0} />
      <Text size="small">nobody could step in</Text>
      <CountLozenge count={1} />
      <Text size="small">one person holds it</Text>
      <CountLozenge count={2} />
      <Text size="small">shared</Text>
    </Inline>
  );
}

function EvidenceModal({ cell, onClose, onPlan }) {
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
      {
        key: 'people',
        content: <Text>{item.people.map((p) => (p.name ? `${p.name} (${p.roles.join(', ').toLowerCase()})` : p.roles.join(', '))).join('; ')}</Text>,
      },
      { key: 'when', content: <Text>{dateLabel(item.latestAt)}</Text> },
    ],
  }));

  // Who appears most, so "one person is on almost all of it" doesn't need counting by eye.
  const tally = new Map();
  for (const item of state.data?.items ?? []) for (const p of item.people) if (p.name) tally.set(p.name, (tally.get(p.name) ?? 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const total = state.data?.items?.length ?? 0;

  return (
    <Modal onClose={onClose} width="large">
        <ModalHeader>
          <ModalTitle>
            {cell.service.name}: {laneName(cell.lane)}
          </ModalTitle>
        </ModalHeader>
        <ModalBody>
          <Stack space="space.200">
            <Text>
              {laneLabel(cell.service.lanes[cell.lane].count, cell.service.lanes[cell.lane].practiceCount)} could step in here. This is the work behind that count,
              newest first. {LANE_HINTS[cell.lane]} in the last few months counts most.
            </Text>
            {state.loading && <Spinner label="Loading the work behind this count" />}
            <ErrorMessage error={state.error} />
            {state.data?.namesHidden && <Text>An admin has turned off absence planning, so this list shows the work but not who did it.</Text>}
            {top.length > 0 && total > 1 && (
              <Text>
                Most often on it: {top.map(([name, n]) => `${name} (${n} of ${total})`).join(', ')}.
              </Text>
            )}
            {state.data && !rows.length && (
              <EmptyState
                header="No recent work in this lane"
                description="Nobody has touched this lane in the last few months. A handover gives someone their first real exposure."
                primaryAction={<Button onClick={onPlan}>Plan a handover</Button>}
              />
            )}
            {rows.length > 0 && (
              <DynamicTable
                head={{ cells: [{ key: 'item', content: 'Work' }, { key: 'people', content: state.data.namesHidden ? 'Roles' : 'People' }, { key: 'when', content: 'Last touched' }] }}
                rows={rows}
                rowsPerPage={10}
              />
            )}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose}>
            Close
          </Button>
        </ModalFooter>
    </Modal>
  );
}

function ChangeSummary({ delta, services }) {
  if (!delta?.changes?.length) return null;
  const name = (id) => services.find((s) => s.id === id)?.name ?? id;
  const rising = delta.changes.filter((c) => c.to >= c.from);
  // Green only when real work did it; a rise through practice is news, not success.
  const solid = rising.length === delta.changes.length && delta.changes.every((c) => !c.toPractice);
  return (
    <SectionMessage appearance={solid ? 'success' : 'information'} title={`Changes since ${dateLabel(delta.since)}`}>
      <Stack space="space.050">
        {delta.changes.map((c) => (
          <Text key={`${c.serviceId}-${c.lane}`}>
            {name(c.serviceId)} {laneName(c.lane)}: {laneLabel(c.from, c.fromPractice).toLowerCase()} to {laneLabel(c.to, c.toPractice).toLowerCase()}
          </Text>
        ))}
      </Stack>
    </SectionMessage>
  );
}

function SourceNote({ overview }) {
  const p = overview.provenance ?? {};
  const from = (lane) =>
    ({
      graph: 'Teamwork Graph',
      bundled: 'the sample bundled with the app',
      jira: 'Jira incidents',
      'jira+graph': 'Jira incidents and Teamwork Graph',
      none: 'nowhere yet',
    })[p[lane]] ?? 'nowhere yet';
  const serviceName = (id) => overview.services?.find((x) => x.id === id)?.name ?? id;
  const partialNames = [
    ...(p.partialLanes ?? []).map(laneName),
    ...(p.partialCells ?? []).map((c) => `${serviceName(c.split(':')[0])} ${laneName(c.split(':')[1])}`),
  ];
  return (
    <Stack space="space.100">
      <Text size="small" color="color.text.subtle">
        Code from {from('code')}. Incidents from {from('incidents')}. Docs from {from('docs')}.
        {overview.syncedAt ? ` Last read ${dateLabel(overview.syncedAt)}.` : ''}
      </Text>
      {p.docs === 'bundled' && p.docsFound && (
        <Text size="small" color="color.text.subtle">
          Teamwork Graph has {p.docsFound.graph} of the sample's {p.docsFound.bundled} pages: it keeps only pages edited in about the last
          30 days, so the full docs history comes from the bundled copy.
        </Text>
      )}
      {(p.incomplete?.length > 0 || partialNames.length > 0) && (
        <SectionMessage appearance="warning" title="Some data is still partial">
          <Text>
            The last read of {partialNames.length ? partialNames.join(', ') : 'some sources'} didn't finish, so{' '}
            {partialNames.length === 1 ? 'it keeps' : 'they keep'} the previous read's data instead of dropping. Each read picks up where the
            last one stopped.
          </Text>
        </SectionMessage>
      )}
    </Stack>
  );
}

function HowWeCount() {
  return (
    <Text size="small" color="color.text.subtle">
      How we count: someone is an understudy in a lane once they have about two pieces of recent work there and at least a quarter of
      the most active person's. Work fades over about three months. A finished handover counts as practice: it shows beside the count,
      never turns a lane green, and fades within weeks unless real work follows. Closing more handover items adds no more. The headline lists incidents first, then code, then docs:
      an incident nobody can take hurts soonest.
    </Text>
  );
}

function TryIt({ onTry }) {
  return (
    <SectionMessage appearance="discovery" title="Try it in 30 seconds">
      <Stack space="space.100">
        <Text>Maya Lindqvist starts six weeks of parental leave soon. See what she holds, then plan her handover.</Text>
        <Inline>
          <Button appearance="primary" onClick={onTry}>
            Plan Maya's leave
          </Button>
        </Inline>
      </Stack>
    </SectionMessage>
  );
}

function MyLanes({ mine }) {
  if (!mine) return null;
  if (!mine.holds.length) {
    return (
      <SectionMessage appearance="information" title="Your lanes (only you see this)">
        <Text>You don't count as an understudy on any lane yet. A handover task is a good way to start.</Text>
      </SectionMessage>
    );
  }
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

function WhatIf({ overview, selected, absence, onSelect, onAbsence, result, loading, error, onPlan }) {
  if (!overview.whatIfEnabled) {
    return (
      <SectionMessage appearance="information" title="Absence planning is off">
        <Text>A Jira admin turned off absence planning on this site. The coverage map and handover plan for current gaps still work.</Text>
      </SectionMessage>
    );
  }
  const options = overview.people.map((p) => ({ label: p.role ? `${p.name}, ${p.role}` : p.name, value: p.id }));
  const value = options.filter((o) => (selected ?? []).includes(o.value));
  return (
    <Stack space="space.300">
      <Inline space="space.200" shouldWrap>
        <Stack space="space.100">
          <Label labelFor="whatif-person">Who will be away?</Label>
          <Select
            inputId="whatif-person"
            isMulti
            options={options}
            value={value}
            placeholder="Choose one or more people"
            onChange={(o) => onSelect((o ?? []).map((x) => x.value))}
          />
        </Stack>
        <Stack space="space.100">
          <Label labelFor="whatif-reason">Why (optional)</Label>
          <Select
            inputId="whatif-reason"
            options={REASONS}
            value={REASONS.find((r) => r.value === absence.reason) ?? null}
            placeholder="Holiday, leave…"
            isClearable
            onChange={(o) => onAbsence({ reason: o?.value ?? null })}
          />
        </Stack>
        <Stack space="space.100">
          <Label labelFor="whatif-from">Away from</Label>
          <DatePicker id="whatif-from" value={absence.from ?? undefined} onChange={(v) => onAbsence({ from: v || null })} />
        </Stack>
        <Stack space="space.100">
          <Label labelFor="whatif-to">Back on</Label>
          <DatePicker id="whatif-to" value={absence.to ?? undefined} onChange={(v) => onAbsence({ to: v || null })} />
        </Stack>
      </Inline>
      <Text>
        Understudy redraws the map without them, so you can cover their areas before they go. With a start date, handover items are
        due a week before it. Nobody is notified. Admins can see that a plan was run, in Settings.
      </Text>
      {loading && <Spinner label="Redrawing coverage" />}
      <ErrorMessage error={error} />
      {!selected?.length && !loading && (
        <EmptyState
          header="Choose who will be away"
          description="Understudy redraws the map without them and shows which lanes fall to one person or nobody."
        />
      )}
      {result && <WhatIfResult result={result} onPlan={onPlan} />}
    </Stack>
  );
}

function WhatIfResult({ result, onPlan }) {
  const several = Array.isArray(result.personId) && result.personId.length > 1;
  const short = several ? 'they are' : `${result.personName.split(' ')[0]} is`;
  const gapRows = result.gaps.map((g) => ({
    key: `${g.serviceId}-${g.lane}`,
    cells: [
      { key: 'service', content: <Text weight="semibold">{g.serviceName}</Text> },
      { key: 'lane', content: <Text>{LANE_LABELS[g.lane]}</Text> },
      { key: 'now', content: <CountLozenge count={g.before} practice={g.beforePractice} /> },
      { key: 'after', content: <CountLozenge count={g.after} practice={g.afterPractice} bold /> },
    ],
  }));
  return (
    <Stack space="space.300">
      <Heading size="medium">
        While {result.personName} {several ? 'are' : 'is'} away{result.absence ? ` (${result.absence})` : ''}
      </Heading>
      {!result.gaps.length ? (
        <Text>No lane falls to one person or nobody. This work is already shared.</Text>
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
                { key: 'after', content: `While ${short} away` },
              ],
            }}
            rows={gapRows}
          />
        </>
      )}
      {result.soleEditorPages.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Pages only {several ? 'they have' : `${result.personName.split(' ')[0]} has`} edited</Heading>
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

function HandoverPlan({ overview, personId: absentId, personName, absence, projects, onCreated }) {
  const [showCurrent, setShowCurrent] = useState(false);
  useEffect(() => setShowCurrent(false), [absentId]);
  const personId = showCurrent ? null : absentId;
  const [plan, setPlan] = useState(null);
  const [code, setCode] = useState(null);
  const [checked, setChecked] = useState({});
  const [projectKey, setProjectKey] = useState(overview.projectKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const load = useCallback(
    (silent = false) => {
      if (!silent) setPlan(null);
      setError(null);
      call('getPlan', personId ? { personId } : {})
      .then((res) => {
        setPlan(res.plan);
        setCode(res.code ?? null);
        setChecked(Object.fromEntries(res.plan.filter((p) => !p.pendingIssueKey && p.candidate).map((p) => [p.id, true])));
      })
        .catch((err) => setError(err.message));
    },
    [personId],
  );
  useEffect(() => load(), [load]);

  const chosen = Object.keys(checked).filter((k) => checked[k]);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      // The code of the plan on screen: if it changed since (someone's work or an item moved), nothing is created.
      const res = await call('createHandovers', { proposalIds: chosen, personId, projectKey, absence: personId ? absence : null, expectCode: code });
      if (res.stale) {
        setError('The plan changed since you opened it, so nothing was created. Check the updated plan and create again.');
        load(true);
        return;
      }
      setResult(res);
      onCreated();
      load(true);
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
          <Inline space="space.050" alignBlock="center">
            <Lozenge appearance="inprogress">In progress</Lozenge>
            {issueLink(p.pendingIssueKey)}
          </Inline>
        ) : (
          <Checkbox
            isChecked={Boolean(checked[p.id])}
            isDisabled={!p.candidate}
            label={`Include: ${p.task.title}`}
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
            <CountLozenge count={p.after} practice={p.afterPractice} />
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
            <Text>
              {p.candidate ? p.candidate.name : 'No one yet'}
              {p.candidate?.noExposure ? ' (a default: nobody has worked here yet)' : ''}
            </Text>
            {p.mentor && <Text>with {p.mentor.name}</Text>}
          </Stack>
        ),
      },
      {
        key: 'payoff',
        content: !p.candidate ? (
          <Text>—</Text>
        ) : p.projected > p.after ? (
          <Stack space="space.050">
            <CountLozenge count={p.projected} practice={(p.afterPractice ?? 0) + 1} />
            <Text size="small" color="color.text.subtle">
              Practice fades within weeks unless {p.candidate.name.split(' ')[0]} does real work there
            </Text>
          </Stack>
        ) : (
          <Text size="small">{Math.round(p.progress * 100)}% of the way to counting. Needs more than one task.</Text>
        ),
      },
    ],
  }));
  const open = (plan ?? []).filter((p) => p.candidate && !p.pendingIssueKey);
  const brief = plan?.length
    ? [
        personId ? `Handover while ${personName} ${Array.isArray(personId) && personId.length > 1 ? 'are' : 'is'} away` : 'Coverage gaps to close',
        '',
        ...plan.map(
          (p) =>
            `- ${p.serviceName} ${laneName(p.lane)}: ${p.task.title}. ${p.candidate ? p.candidate.name : 'No one yet'}${p.mentor ? `, with ${p.mentor.name}` : ''}.${p.pendingIssueKey ? ` In progress as ${p.pendingIssueKey}.` : ''}`,
        ),
      ].join('\n')
    : '';
  const closes = open.filter((p) => p.projected > p.after).length;

  return (
    <Stack space="space.300">
      {personId ? (
        <Inline space="space.100" alignBlock="center">
          <Heading size="medium">Handover for {personName}</Heading>
          <Button appearance="subtle" onClick={() => setShowCurrent(true)}>
            Show current gaps instead
          </Button>
        </Inline>
      ) : (
        <Inline space="space.100" alignBlock="center">
          <Heading size="medium">Current gaps</Heading>
          {absentId && (
            <Button appearance="subtle" onClick={() => setShowCurrent(false)}>
              Back to {personName}'s handover
            </Button>
          )}
        </Inline>
      )}
      <Text>
        Each task gives one person real exposure to a lane. A finished task counts as practice right away, and as full credit once that
        person does real work in the lane.{personId ? '' : " A lane where someone is already in practice isn't listed again."}
      </Text>
      <ErrorMessage error={error} />
      {!plan && !error && <Spinner label="Building the plan" />}
      {plan && !plan.length && (
        <EmptyState
          header={personId ? `${personName} leaves no gaps` : 'Every lane has at least two people'}
          description="Nothing to hand over right now. Plan an absence to check one person's areas."
        />
      )}
      {plan && plan.length > 0 && (
        <>
          <DynamicTable
            head={{
              cells: [
                { key: 'pick', content: 'Include' },
                { key: 'gap', content: 'Gap' },
                { key: 'task', content: 'Task' },
                { key: 'who', content: 'Understudy' },
                { key: 'payoff', content: 'After the task' },
              ],
            }}
            rows={rows}
          />
          {open.length > 0 && (
            <Text>
              Doing all {open.length}: {closes === open.length ? 'every gap gains a person in practice.' : `${plural(closes, 'gap gains', 'gaps gain')} a person in practice; ${plural(open.length - closes, 'needs', 'need')} more than one task or some real work in the lane.`}
            </Text>
          )}
          <Stack space="space.100">
            <Label labelFor="plan-brief">Handover brief to paste into a page, chat or email</Label>
            <TextArea id="plan-brief" isReadOnly isMonospaced minimumRows={Math.min(10, (plan?.length ?? 0) + 3)} value={brief} />
          </Stack>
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
            {result.created.length > 0 && (
              <Inline space="space.100" shouldWrap>
                {result.created.map((c) => issueLink(c.issueKey))}
              </Inline>
            )}
            {result.created
              .filter((c) => c.dropped?.length)
              .map((c) => (
                <Text key={`d-${c.issueKey}`}>
                  {c.issueKey} was created without its {c.dropped.join(' or ')}, because Jira refused it. Set it on the work item.
                </Text>
              ))}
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
      { key: 'key', content: issueLink(h.issueKey) },
      { key: 'gap', content: <Text>{`${name(h.serviceId)} ${laneName(h.lane)}`}</Text> },
      { key: 'who', content: <Text>{h.personName}</Text> },
      {
        key: 'status',
        content: !h.closedAt ? (
          <Lozenge appearance="inprogress">Open</Lozenge>
        ) : h.practice ? (
          <Lozenge appearance="moved">Done, practice</Lozenge>
        ) : (
          <Lozenge appearance="success">Done, counts in full</Lozenge>
        ),
      },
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
  const [saved, setSaved] = useState(false);
  const [mapText, setMapText] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshResult, setRefreshResult] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [confirmLive, setConfirmLive] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestNote, setSuggestNote] = useState(null);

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
    setSaved(false);
    try {
      await call('updateSettings', patch);
      setSaved(Object.keys(patch)[0]);
      load();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const suggest = async () => {
    setSuggesting(true);
    setError(null);
    try {
      const res = await call('suggestServiceMap');
      if (res.serviceMap.length) {
        setMapText(JSON.stringify(res.serviceMap, null, 2));
        setSuggestNote(`Drafted ${plural(res.serviceMap.length, 'service', 'services')} from your repositories and pages. Check it, then save.`);
      } else {
        setSuggestNote(
          res.configured
            ? 'No repositories found in Teamwork Graph yet. Start from the example instead.'
            : 'Teamwork Graph queries are not set up yet, so there is nothing to draft from. Start from the example instead.',
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSuggesting(false);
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
        <SectionHead title="Default Jira space" saved={!saving && ["projectKey"].includes(saved)} />
        <Label labelFor="settings-project">Handover work items go here unless you choose another space</Label>
        <Select
          inputId="settings-project"
          options={projectOptions}
          value={projectOptions.find((o) => o.value === settings.projectKey) ?? null}
          placeholder="Choose a space"
          onChange={(o) => save({ projectKey: o?.value ?? null })}
        />
      </Stack>

      <Stack space="space.100">
        <SectionHead title="Data" saved={!saving && ["mode"].includes(saved)} />
        <RadioGroup
          name="mode"
          isDisabled={!isAdmin || saving}
          value={settings.mode}
          options={[
            { name: 'mode', value: 'sample', label: 'Sample company: Fernhill Payments, a fictional team' },
            { name: 'mode', value: 'live', label: "This site's own data" },
          ]}
          onChange={(e) => (e.target.value === 'live' && !settings.serviceMap?.length ? setConfirmLive(true) : save({ mode: e.target.value }))}
        />
        {confirmLive && (
          <SectionMessage appearance="warning" title="Switch to this site's data?">
            <Stack space="space.100">
              <Text>
                Coverage starts empty until you add a service map below. Understudy can draft one from your repositories and pages. You
                can switch back to the sample at any time.
              </Text>
              <Inline space="space.100">
                <Button
                  appearance="primary"
                  onClick={() => {
                    setConfirmLive(false);
                    save({ mode: 'live' });
                  }}
                >
                  Switch
                </Button>
                <Button appearance="subtle" onClick={() => setConfirmLive(false)}>
                  Keep the sample
                </Button>
              </Inline>
            </Stack>
          </SectionMessage>
        )}
        {!isAdmin && <Text>Only a Jira admin can switch data or turn absence planning on or off.</Text>}
      </Stack>

      {settings.mode === 'live' && (
        <Stack space="space.100">
          <SectionHead title="Service map" saved={!saving && ["serviceMap"].includes(saved)} />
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
          {suggestNote && <Text>{suggestNote}</Text>}
          <Inline space="space.100">
            <LoadingButton isLoading={suggesting} isDisabled={!isAdmin} onClick={suggest}>
              Draft from my data
            </LoadingButton>
            <LoadingButton appearance="primary" isLoading={saving} isDisabled={!isAdmin} onClick={() => save({ serviceMap: mapText || '[]' })}>
              Save service map
            </LoadingButton>
          </Inline>
        </Stack>
      )}

      <Stack space="space.100">
        <SectionHead title="Alerts" saved={!saving && ["alertsEnabled","alertProjectKey"].includes(saved)} />
        <Toggle
          id="alerts-toggle"
          label="Comment in Jira when a lane drops to one person or nobody"
          isChecked={settings.alertsEnabled !== false}
          isDisabled={!isAdmin || saving}
          onChange={() => save({ alertsEnabled: settings.alertsEnabled === false })}
        />
        <Label labelFor="settings-alert-project">Alert space (an admin chooses it)</Label>
        <Select
          inputId="settings-alert-project"
          isDisabled={!isAdmin || saving}
          options={projectOptions}
          value={projectOptions.find((o) => o.value === settings.alertProjectKey) ?? null}
          placeholder={isAdmin ? 'Choose a space' : 'Not set yet'}
          onChange={(o) => save({ alertProjectKey: o?.value ?? null })}
        />
        <Text>
          Each night Understudy checks for drops and comments on one "Understudy coverage watch" work item in this space. Watch that item
          to get the alerts by email. Lanes or services whose last read was partial are left out. On live data, any lane or service not read
          in full for a day and a half is left out and named in the comment, and the rest are still checked.
        </Text>
        {settings.watchIssueKey && <Inline>{issueLink(settings.watchIssueKey)}</Inline>}
        {settings.alertsEnabled !== false && !settings.alertProjectKey && (
          <SectionMessage appearance="warning" title="Alerts have nowhere to go yet">
            <Text>
              {isAdmin
                ? 'Alerts are on but no alert space is chosen, so nothing will be posted. Choose an alert space above.'
                : 'Alerts are on but an admin hasn\'t chosen an alert space yet, so nothing will be posted.'}
            </Text>
          </SectionMessage>
        )}
        {settings.alertError && (
          <SectionMessage appearance="warning" title="Alerts need attention">
            <Text>
              {settings.alertError} Check that Understudy can create work items and add comments in the alert space.
            </Text>
          </SectionMessage>
        )}
      </Stack>

      <Stack space="space.100">
        <SectionHead title="Privacy" saved={!saving && ["whatIfEnabled"].includes(saved)} />
        <Toggle
          id="whatif-toggle"
          label="Allow absence planning"
          isChecked={settings.whatIfEnabled}
          isDisabled={!isAdmin || saving}
          onChange={() => save({ whatIfEnabled: !settings.whatIfEnabled })}
        />
        <Text>
          The map shows counts, never a ranking of people. Each absence plan is logged below for admins. Turn absence planning off to
          hide it, and the names in the evidence, for everyone on this site.
        </Text>
        {isAdmin && (
          <Stack space="space.050">
            <Text weight="semibold">Recent absence plans</Text>
            {view.audit?.length ? (
              view.audit.map((a, i) => (
                <Text key={i} size="small">
                  {dateLabel(a.at)}: {a.by} {a.action === 'handover' ? 'created handover items for' : 'planned for'} {a.subject}
                </Text>
              ))
            ) : (
              <Text size="small">None yet.</Text>
            )}
          </Stack>
        )}
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Sources</Heading>
        {settings.mode === 'sample' && <Text>{ingestLabel(ingest)}</Text>}
        {ingest?.errors?.length > 0 && (
          <SectionMessage appearance="warning" title="Some sample objects were not accepted">
            <Stack space="space.050">
              {ingest.errors.slice(0, 5).map((e, i) => (
                <Text key={i}>{e}</Text>
              ))}
            </Stack>
          </SectionMessage>
        )}
        <Text>
          {queries.length
            ? `Understudy reads ${queries.length} Teamwork Graph ${queries.length === 1 ? 'source' : 'sources'}: ${queries.map(sourceName).join(', ')}.`
            : 'No Teamwork Graph sources are set up in this version of the app, so the bundled sample is used.'}
        </Text>
        <Inline>
          <LoadingButton isLoading={refreshing} onClick={refresh}>
            Check sources
          </LoadingButton>
        </Inline>
        {refreshResult && (
          <Stack space="space.050">
            <Text>{refreshResult.synced ? `Read at ${new Date(refreshResult.syncedAt).toLocaleTimeString()}.` : notReadLabel(refreshResult)}</Text>
            {(refreshResult.reports ?? []).map((r) => (
              <Text key={r.name}>
                {sourceName(r.name)}: {r.error ? (r.skipped ? 'not read this time; it goes first next time' : "couldn't be read") : `${r.rows} ${r.rows === 1 ? 'record' : 'records'}${r.complete ? '' : ' so far, the rest next time'}`}.
              </Text>
            ))}
            {isAdmin && (refreshResult.reports ?? []).some((r) => r.error && !r.skipped) && (
              <Inline>
                <Button appearance="subtle" onClick={() => setShowDetails(!showDetails)}>
                  {showDetails ? 'Hide details' : 'Show details for support'}
                </Button>
              </Inline>
            )}
            {showDetails &&
              (refreshResult.reports ?? [])
                .filter((r) => r.error)
                .map((r) => (
                  <Text key={`d-${r.name}`} size="small" color="color.text.subtle">
                    {r.name}: {r.error}
                  </Text>
                ))}
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}

/** A settings section's heading, with "Saved." beside it right after a change in that section. */
function SectionHead({ title, saved }) {
  return (
    <Inline space="space.100" alignBlock="center">
      <Heading size="small">{title}</Heading>
      {saved && (
        <Text size="small" color="color.text.success">
          Saved.
        </Text>
      )}
    </Inline>
  );
}

const SOURCE_NAMES = {
  PULL_REQUESTS: 'pull requests (authors and reviewers)',
  PR_AUTHORS_ATLASSIAN: 'pull requests by Atlassian accounts',
  DOCUMENTS: 'documents (creators and editors)',
  CONFLUENCE_CONTRIBUTORS: 'Confluence pages',
  WORK_ITEMS: 'incidents from other tools',
};
const sourceName = (name) => {
  if (SOURCE_NAMES[name]) return SOURCE_NAMES[name];
  if (name.startsWith('Jira incidents: ')) return `Jira incidents for ${name.slice(16)}`;
  if (name.startsWith('probe: ')) return `Check: ${name.slice(7)}`;
  return name;
};

const CONNECT_PATH =
  'Atlassian Administration, your site, Connected apps, Understudy, Connections, Teamwork Graph connectors, then Connect on "Fernhill sample" and accept the terms';

function ingestLabel(ingest) {
  if (!ingest) return `The sample isn't in Teamwork Graph yet, so the copy bundled with the app is used. To connect it: ${CONNECT_PATH}.`;
  const when = dateLabel(ingest.finishedAt ?? ingest.startedAt);
  if (ingest.state === 'running') return `Loading the sample into Teamwork Graph (started ${when}).`;
  if (ingest.state === 'failed') return `The sample couldn't be loaded into Teamwork Graph (${when}). The bundled copy is used meanwhile.`;
  return `Sample connected ${when}: ${ingest.objects.accepted} objects and ${ingest.users.accepted} people are in Teamwork Graph.`;
}

function notReadLabel(r) {
  return (
    {
      'not-connected': `Not read: the sample isn't connected yet. ${CONNECT_PATH}.`,
      'no-queries': 'Not read: this version of the app has no Teamwork Graph sources set up.',
      'no-service-map': 'Not read: live data needs a service map first (Data, above).',
      error: `Not read: something went wrong${r.error ? ` (${r.error.slice(0, 120)})` : ''}. Try again in a few minutes.`,
    }[r.reason] ?? `Not read (${r.reason}).`
  );
}

// ---------------------------------------------------------------- app

function Header({ overview, onRefresh, refreshing }) {
  return (
    <Stack space="space.100">
      <Inline spread="space-between" alignBlock="center">
        <Text>Know who steps in before someone steps away.</Text>
        <Inline space="space.100" alignBlock="center">
          {refreshing && <Text size="small" color="color.text.subtle">Reading the latest data…</Text>}
          <LoadingButton appearance="subtle" isLoading={refreshing} onClick={onRefresh}>
            Read latest data
          </LoadingButton>
        </Inline>
      </Inline>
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
  const [absence, setAbsenceState] = useState({ reason: null, from: null, to: null });
  const [whatIf, setWhatIf] = useState({ result: null, loading: false, error: null });

  const loadOverview = useCallback(async (refresh = false) => {
    try {
      const next = await call('getOverview', { refresh });
      setOverview(next);
      setError(null);
      return next;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  // Only the newest request may set the result: changing people or dates quickly can't show an older answer.
  const whatIfSeq = useRef(0);
  const runWhatIf = async (ids, abs = absence) => {
    const personId = [].concat(ids ?? []).filter(Boolean);
    const seq = ++whatIfSeq.current;
    setPerson(personId.length ? personId : null);
    if (!personId.length) return setWhatIf({ result: null, loading: false, error: null });
    setWhatIf((w) => ({ result: w.result, loading: true, error: null }));
    try {
      const payload = { personId, reason: abs.reason ?? undefined, from: abs.from ?? undefined, to: abs.to ?? undefined };
      const result = await call('whatIf', payload);
      if (seq === whatIfSeq.current) setWhatIf({ result, loading: false, error: null });
    } catch (err) {
      if (seq === whatIfSeq.current) setWhatIf({ result: null, loading: false, error: err.message });
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadOverview(true);
    if (person) await runWhatIf(person);
    setRefreshing(false);
  };

  useEffect(() => {
    // Paint from the cache first; if it's stale, read the latest data in the background.
    loadOverview().then(async (first) => {
      if (!first?.stale) return;
      setRefreshing(true);
      await loadOverview(true);
      setRefreshing(false);
    });
    call('getSettings')
      .then((v) => setProjects(v.projects))
      .catch(() => setProjects([]));
  }, [loadOverview]);

  const setAbsence = (patch) => {
    const next = { ...absence, ...patch };
    setAbsenceState(next);
    if (person) runWhatIf(person, next);
  };

  /** The demo: Maya's six weeks of parental leave, starting about three weeks from today. */
  const tryDemo = () => {
    const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const demo = { reason: 'Parental leave', from: day(21), to: day(63) };
    setAbsenceState(demo);
    runWhatIf([DEMO_PERSON], demo);
    setTab(TAB.whatIf);
  };

  const personName = useMemo(() => {
    const names = (person ?? []).map((id) => overview?.people.find((p) => p.id === id)?.name).filter(Boolean);
    return names.length <= 1 ? names[0] ?? null : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  }, [overview, person]);

  if (!overview) {
    return error ? (
      <Box padding="space.300">
        <Stack space="space.200">
          <ErrorMessage error={error} />
          <Inline>
            <Button onClick={() => loadOverview()}>Try again</Button>
          </Inline>
        </Stack>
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
            <Tab>Plan an absence</Tab>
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
                  <Headline services={overview.services} />
                  {overview.mode === 'sample' && overview.whatIfEnabled && !whatIf.result && <TryIt onTry={tryDemo} />}
                  <MyLanes mine={overview.mine} />
                  <CoverageMap overview={overview} onOpenCell={(service, lane) => setCell({ service, lane })} />
                  <Legend />
                  <HowWeCount />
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
                absence={absence}
                onAbsence={setAbsence}
                onSelect={(id) => runWhatIf(id)}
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
                overview={overview}
                personId={overview.whatIfEnabled ? person : null}
                personName={personName}
                absence={absence}
                projects={projects}
                onCreated={() => loadOverview()}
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
      <ModalTransition>
        {cell && (
          <EvidenceModal
            cell={cell}
            onClose={() => setCell(null)}
            onPlan={() => {
              setCell(null);
              setTab(TAB.plan);
            }}
          />
        )}
      </ModalTransition>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
