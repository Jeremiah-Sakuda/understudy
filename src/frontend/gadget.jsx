import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';

/** jira:dashboardGadget: a weekly glance at who could step in. Counts only, no names. */
const countLabel = (n) => (n === 0 ? 'Nobody' : n === 1 ? '1 person' : `${n} people`);
const appearance = (n) => (n <= 0 ? 'removed' : n === 1 ? 'moved' : 'success');

/** The global page lives at /jira/apps/<appId>/<envId>; both are in the gadget's localId. */
function pageUrl(context) {
  const m = /extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//i.exec(context?.localId ?? '');
  return m ? `/jira/apps/${m[1]}/${m[2]}` : null;
}

function Gadget() {
  const context = useProductContext();
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    invoke('getGadget', {})
      .then((res) => (res?.error ? setState({ error: res.error }) : setState({ data: res })))
      .catch((err) => setState({ error: String(err?.message ?? err) }));
  }, []);

  if (state.loading) return <Spinner label="Counting who could step in" />;
  if (state.error) {
    return (
      <SectionMessage appearance="warning" title="Understudy couldn't load">
        <Text>{state.error}</Text>
      </SectionMessage>
    );
  }
  const d = state.data;
  const url = pageUrl(context);
  return (
    <Stack space="space.200">
      <Text weight="semibold">
        {d.lanes === 0
          ? 'No work has been read yet. Open Understudy and choose Read latest data.'
          : d.none + d.single === 0
          ? 'Every lane has at least two people who could step in.'
          : [
              d.none ? `${d.none} of ${d.lanes} lanes ${d.none === 1 ? 'has' : 'have'} nobody who could step in.` : '',
              d.single ? `${d.single} of ${d.lanes} ${d.single === 1 ? 'rests' : 'rest'} on one person.` : '',
            ]
              .filter(Boolean)
              .join(' ')}
      </Text>
      {d.riskiest.length > 0 && (
        <Stack space="space.100">
          {d.riskiest.map((s) => (
            <Inline key={s.id} space="space.100" alignBlock="center">
              <Lozenge appearance={appearance(s.coverage)}>{countLabel(s.coverage)}</Lozenge>
              <Text>
                {s.name}: {s.weakestLanes.join(' and ').toLowerCase()}
              </Text>
            </Inline>
          ))}
        </Stack>
      )}
      {d.week && (
        <Text size="small" color="color.text.subtle">
          This week: {d.week.gained} {d.week.gained === 1 ? 'lane' : 'lanes'} gained someone, {d.week.lost} lost someone.
        </Text>
      )}
      {d.mode === 'sample' && <Text size="small">Sample data: {d.company}, a fictional team.</Text>}
      {url ? (
        <Link href={url} openNewTab={false}>
          Open Understudy
        </Link>
      ) : (
        <Text size="small">Open Understudy from the Apps menu for the full map.</Text>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Gadget />
  </React.StrictMode>,
);
