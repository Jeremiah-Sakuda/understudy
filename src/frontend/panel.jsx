import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

/**
 * jira:issuePanel: on a handover work item, says which gap it closes and whether it has
 * counted yet. On any other work item it says so in one line.
 */
// What counts as real work in each lane, for the panel's "fades unless" line.
const REAL_WORK = {
  code: 'authoring or reviewing a pull request',
  incidents: 'handling an incident',
  docs: 'editing a runbook or page',
};
const countLabel = (n) => (n === 0 ? 'nobody' : n === 1 ? 'one person' : `${n} people`);
// Practice is named separately, so finishing the task never reads as full cover.
const laneNow = (count, practice = 0) =>
  !practice
    ? `${countLabel(count)} could step in here`
    : count === practice
      ? `nobody with real work could step in here, and ${practice} ${practice === 1 ? 'person is' : 'people are'} in practice`
      : `${countLabel(count - practice)} could step in here, plus ${practice} in practice`;

function Panel() {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    invoke('getIssueHandover', {})
      .then((res) => (res?.error ? setState({ error: res.error }) : setState({ data: res })))
      .catch((err) => setState({ error: String(err?.message ?? err) }));
  }, []);

  if (state.loading) return <Spinner label="Checking Understudy" />;
  if (state.error) {
    return (
      <SectionMessage appearance="warning" title="Understudy couldn't read this item">
        <Text>{state.error}</Text>
      </SectionMessage>
    );
  }
  const h = state.data?.handover;
  if (!h) return <Text>This work item isn't an Understudy handover.</Text>;

  const lane = `${h.serviceName} ${h.laneLabel.toLowerCase()}`;
  let status;
  if (!h.closedAt) {
    status = (
      <Text>
        When this is done, it counts as practice for {h.personName} in {lane}. It becomes lasting credit once {h.personName} does
        real work there.
      </Text>
    );
  } else if (h.evidenced) {
    status = (
      <Text>
        Done, and {h.personName} has done real work in {lane} since. This counts in full.
      </Text>
    );
  } else {
    status = (
      <Text>
        Done. It counts as practice for now and fades within weeks unless {h.personName} does real work in {lane}, such as{' '}
        {REAL_WORK[h.lane] ?? 'real work in that lane'}.
      </Text>
    );
  }

  return (
    <Stack space="space.150">
      <Stack space="space.050">
        <Text weight="semibold">Closes a gap in {lane}</Text>
        <Text>
          Understudy for this lane: {h.personName}. Today {laneNow(h.count, h.practiceCount)}.
        </Text>
      </Stack>
      <Lozenge appearance={!h.closedAt ? 'inprogress' : h.evidenced ? 'success' : 'moved'}>
        {!h.closedAt ? 'Open' : h.evidenced ? 'Counts in full' : 'Practice'}
      </Lozenge>
      {status}
      {h.mode === 'sample' && <Text>Sample data: the people named here are fictional members of Fernhill Payments.</Text>}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Panel />
  </React.StrictMode>,
);
