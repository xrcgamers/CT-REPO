"use client";

import {
  useEffect,
  useMemo,
  useState,
} from 'react';
import Link from 'next/link';

import {
  StaffShell,
} from '@/components/staff-shell';
import {
  deleteJson,
  getJson,
  patchJson,
  postJson,
} from '@/lib/api';

type ServiceType =
  | 'BABY_CARE'
  | 'ELDERLY_CARE'
  | 'SPECIAL_NEEDS_CARE'
  | 'HOME_CARE';

type DefinitionListRow = {
  id: string;
  serviceType: ServiceType;
  version: number;
  status:
    | 'DRAFT'
    | 'ACTIVE'
    | 'RETIRED';
  displayName: string;
  _count?: {
    categories: number;
  };
};

type Option = {
  id: string;
  code: string;
  label: string;
};

type Question = {
  id: string;
  code: string;
  prompt: string;
  answerType: string;
  required: boolean;
  options: Option[];
};

type Item = {
  id: string;
  code: string;
  displayName: string;
  description?: string | null;
  itemKind: string;
  recipientScope: string;
  quantityMode: string;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  questions: Question[];
};

type Category = {
  id: string;
  code: string;
  displayName: string;
  description?: string | null;
  items: Item[];
};

type Definition = {
  id: string;
  serviceType: ServiceType;
  version: number;
  status:
    | 'DRAFT'
    | 'ACTIVE'
    | 'RETIRED';
  displayName: string;
  shortDescription?: string | null;
  clientIntroText?: string | null;
  recipientMode:
    | 'NONE'
    | 'SINGLE'
    | 'MULTIPLE';
  durationMode:
    | 'CLIENT_CHOOSES'
    | 'CALCULATED_FROM_WORKLOAD';
  supportsRecurring: boolean;
  supportsCombinedCare: boolean;
  categories: Category[];
};

type RecipientField = {
  id: string;
  code: string;
  label: string;
  answerType: string;
  required: boolean;
};

const LABELS: Record<
  ServiceType,
  string
> = {
  BABY_CARE: 'Baby Care',
  ELDERLY_CARE: 'Elderly Care',
  SPECIAL_NEEDS_CARE:
    'Special Needs Care',
  HOME_CARE: 'Home Care',
};

const SERVICES =
  Object.keys(
    LABELS,
  ) as ServiceType[];

export default function ServiceDefinitionsPage() {
  const [rows, setRows] =
    useState<DefinitionListRow[]>([]);
  const [selectedId, setSelectedId] =
    useState('');
  const [definition, setDefinition] =
    useState<Definition | null>(null);
  const [
    recipientFields,
    setRecipientFields,
  ] = useState<RecipientField[]>([]);
  const [busy, setBusy] =
    useState('');
  const [error, setError] =
    useState('');
  const [message, setMessage] =
    useState('');

  async function loadList() {
    const response =
      await getJson<{
        success: true;
        data: DefinitionListRow[];
      }>('/staff/service-definitions');

    setRows(response.data ?? []);

    if (!selectedId) {
      const draft =
        response.data?.find(
          (
            row: DefinitionListRow,
          ) =>
            row.status ===
            'DRAFT',
        );

      const active =
        response.data?.find(
          (
            row: DefinitionListRow,
          ) =>
            row.status ===
            'ACTIVE',
        );

      const initial =
        draft ??
        active ??
        response.data?.[0];

      if (initial) {
        setSelectedId(
          initial.id,
        );
      }
    }
  }

  async function loadDetail(
    id: string,
  ) {
    if (!id) return;

    setError('');

    const response =
      await getJson<{
        success: true;
        data: {
          definition: Definition;
          recipientAttributes:
            RecipientField[];
        };
      }>(
        `/staff/service-definitions/${id}`,
      );

    setDefinition(
      response.data.definition,
    );
    setRecipientFields(
      response.data
        .recipientAttributes ?? [],
    );
  }

  useEffect(() => {
    void loadList().catch(
      (e) =>
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load service definitions.',
        ),
    );
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(
        selectedId,
      ).catch((e) =>
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load service workspace.',
        ),
      );
    }
  }, [selectedId]);

  const readOnly =
    definition?.status !==
    'DRAFT';

  const versionsByService =
    useMemo(() => {
      const map =
        new Map<
          ServiceType,
          DefinitionListRow[]
        >();

      for (const service of SERVICES) {
        map.set(service, []);
      }

      for (const row of rows) {
        map
          .get(row.serviceType)
          ?.push(row);
      }

      return map;
    }, [rows]);

  async function refresh() {
    await loadList();
    if (selectedId) {
      await loadDetail(
        selectedId,
      );
    }
  }

  function saved(
    text: string,
  ) {
    setError('');
    setMessage(text);
  }

  async function createDraft(
    serviceType: ServiceType,
  ) {
    if (busy) return;

    setBusy('create');
    setError('');
    setMessage('');

    try {
      const versions =
        versionsByService.get(
          serviceType,
        ) ?? [];

      const source =
        versions.find(
          (row) =>
            row.status ===
            'ACTIVE',
        ) ??
        versions[0];

      const response =
        await postJson<{
          success: true;
          data: {
            definition: Definition;
          };
        }>(
          '/staff/service-definitions',
          {
            serviceType,
            displayName:
              LABELS[
                serviceType
              ],
            recipientMode:
              serviceType ===
              'HOME_CARE'
                ? 'NONE'
                : 'MULTIPLE',
            durationMode:
              serviceType ===
              'HOME_CARE'
                ? 'CALCULATED_FROM_WORKLOAD'
                : 'CLIENT_CHOOSES',
            supportsRecurring: true,
            supportsCombinedCare:
              true,
            copyFromId:
              source?.id ?? null,
          },
        );

      setSelectedId(
        response.data.definition
          .id,
      );
      saved(
        `${LABELS[serviceType]} draft created.`,
      );
      await loadList();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not create draft.',
      );
    } finally {
      setBusy('');
    }
  }

  async function publish() {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    setBusy('publish');

    try {
      await postJson(
        `/staff/service-definitions/${definition.id}/publish`,
        {},
      );

      saved(
        `${definition.displayName} v${definition.version} published.`,
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not publish service definition.',
      );
    } finally {
      setBusy('');
    }
  }

  async function saveOverview(
    form: HTMLFormElement,
  ) {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    const fd =
      new FormData(form);

    setBusy('overview');

    try {
      await patchJson(
        `/staff/service-definitions/${definition.id}`,
        {
          displayName:
            String(
              fd.get(
                'displayName',
              ) ?? '',
            ),
          shortDescription:
            String(
              fd.get(
                'shortDescription',
              ) ?? '',
            ) || null,
          clientIntroText:
            String(
              fd.get(
                'clientIntroText',
              ) ?? '',
            ) || null,
          recipientMode:
            String(
              fd.get(
                'recipientMode',
              ),
            ),
          durationMode:
            String(
              fd.get(
                'durationMode',
              ),
            ),
          supportsRecurring:
            fd.get(
              'supportsRecurring',
            ) === 'on',
          supportsCombinedCare:
            fd.get(
              'supportsCombinedCare',
            ) === 'on',
        },
      );

      saved(
        'Service overview saved.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not save service overview.',
      );
    } finally {
      setBusy('');
    }
  }

  async function addCategory(
    form: HTMLFormElement,
  ) {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    const fd =
      new FormData(form);
    setBusy('category');

    try {
      await postJson(
        `/staff/service-definitions/${definition.id}/categories`,
        {
          code: String(
            fd.get('code') ??
              '',
          ),
          displayName: String(
            fd.get(
              'displayName',
            ) ?? '',
          ),
          description:
            String(
              fd.get(
                'description',
              ) ?? '',
            ) || null,
          sortOrder:
            Number(
              fd.get(
                'sortOrder',
              ) ?? 0,
            ) || 0,
          active: true,
        },
      );

      form.reset();
      saved(
        'Category added.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not add category.',
      );
    } finally {
      setBusy('');
    }
  }

  async function addItem(
    categoryId: string,
    form: HTMLFormElement,
  ) {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    const fd =
      new FormData(form);

    setBusy(
      `item-${categoryId}`,
    );

    try {
      await postJson(
        `/staff/service-definitions/${definition.id}/categories/${categoryId}/items`,
        {
          code: String(
            fd.get('code') ??
              '',
          ),
          displayName: String(
            fd.get(
              'displayName',
            ) ?? '',
          ),
          description:
            String(
              fd.get(
                'description',
              ) ?? '',
            ) || null,
          itemKind: String(
            fd.get(
              'itemKind',
            ),
          ),
          recipientScope:
            String(
              fd.get(
                'recipientScope',
              ),
            ),
          quantityMode:
            String(
              fd.get(
                'quantityMode',
              ),
            ),
          minimumQuantity:
            String(
              fd.get(
                'minimumQuantity',
              ) ?? '',
            ) === ''
              ? null
              : Number(
                  fd.get(
                    'minimumQuantity',
                  ),
                ),
          maximumQuantity:
            String(
              fd.get(
                'maximumQuantity',
              ) ?? '',
            ) === ''
              ? null
              : Number(
                  fd.get(
                    'maximumQuantity',
                  ),
                ),
          allowsCustomAddon:
            fd.get(
              'allowsCustomAddon',
            ) === 'on',
          requiresNotes:
            fd.get(
              'requiresNotes',
            ) === 'on',
          active: true,
          sortOrder:
            Number(
              fd.get(
                'sortOrder',
              ) ?? 0,
            ) || 0,
        },
      );

      form.reset();
      saved(
        'Service item added.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not add service item.',
      );
    } finally {
      setBusy('');
    }
  }

  async function removeItem(
    item: Item,
  ) {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    setBusy(
      `remove-${item.id}`,
    );

    try {
      await deleteJson(
        `/staff/service-definitions/${definition.id}/items/${item.id}`,
      );
      saved(
        `${item.displayName} removed from this draft.`,
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not remove item.',
      );
    } finally {
      setBusy('');
    }
  }

  async function addQuestion(
    itemId: string,
    form: HTMLFormElement,
  ) {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    const fd =
      new FormData(form);
    setBusy(
      `question-${itemId}`,
    );

    try {
      await postJson(
        `/staff/service-definitions/${definition.id}/items/${itemId}/questions`,
        {
          code: String(
            fd.get('code') ??
              '',
          ),
          prompt: String(
            fd.get('prompt') ??
              '',
          ),
          helpText:
            String(
              fd.get(
                'helpText',
              ) ?? '',
            ) || null,
          answerType:
            String(
              fd.get(
                'answerType',
              ),
            ),
          required:
            fd.get(
              'required',
            ) === 'on',
          active: true,
          sortOrder: 0,
        },
      );

      form.reset();
      saved(
        'Follow-up question added.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not add question.',
      );
    } finally {
      setBusy('');
    }
  }

  async function addRecipientField(
    form: HTMLFormElement,
  ) {
    if (
      !definition ||
      readOnly ||
      busy
    )
      return;

    const fd =
      new FormData(form);
    setBusy(
      'recipient-field',
    );

    try {
      await postJson(
        `/staff/service-definitions/${definition.id}/recipient-fields`,
        {
          code: String(
            fd.get('code') ??
              '',
          ),
          label: String(
            fd.get('label') ??
              '',
          ),
          helpText:
            String(
              fd.get(
                'helpText',
              ) ?? '',
            ) || null,
          answerType:
            String(
              fd.get(
                'answerType',
              ),
            ),
          required:
            fd.get(
              'required',
            ) === 'on',
          active: true,
          sortOrder:
            recipientFields.length,
        },
      );

      form.reset();
      saved(
        'Recipient field saved.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not save recipient field.',
      );
    } finally {
      setBusy('');
    }
  }

  return (
    <StaffShell
      title="Service Definitions"
      subtitle="Control what clients see and choose for each CareTake service."
    >
      <div className="stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>
                Service workspace
              </h2>
              <p className="muted">
                Pricing controls cost.
                Service Definitions
                control questions,
                activities, tasks and
                quantities.
              </p>
            </div>
            <Link
              className="button"
              href="/pricing/workspace"
            >
              Pricing Policy
            </Link>
          </div>

          <div className="action-row">
            {SERVICES.map(
              (service) => (
                <button
                  className="button"
                  key={service}
                  disabled={
                    !!busy
                  }
                  onClick={() =>
                    void createDraft(
                      service,
                    )
                  }
                >
                  New{' '}
                  {LABELS[service]}{' '}
                  draft
                </button>
              ),
            )}
          </div>

          <label className="field">
            Version
            <select
              value={selectedId}
              onChange={(e) =>
                setSelectedId(
                  e.target.value,
                )
              }
            >
              {rows.map(
                (row) => (
                  <option
                    key={row.id}
                    value={row.id}
                  >
                    {
                      LABELS[
                        row.serviceType
                      ]
                    }{' '}
                    · v{row.version} ·{' '}
                    {row.status}
                  </option>
                ),
              )}
            </select>
          </label>
        </section>

        {error ? (
          <section className="panel">
            <strong>
              Action required
            </strong>
            <p>{error}</p>
          </section>
        ) : null}

        {message ? (
          <section className="panel">
            <strong>Saved</strong>
            <p>{message}</p>
          </section>
        ) : null}

        {definition ? (
          <>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    {
                      definition.displayName
                    }{' '}
                    v
                    {
                      definition.version
                    }
                  </h2>
                  <p className="muted">
                    {
                      definition.status
                    }
                  </p>
                </div>

                {!readOnly ? (
                  <button
                    className="primary-button"
                    disabled={
                      !!busy
                    }
                    onClick={() =>
                      void publish()
                    }
                  >
                    {busy ===
                    'publish'
                      ? 'Publishing…'
                      : 'Publish version'}
                  </button>
                ) : null}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveOverview(
                    e.currentTarget,
                  );
                }}
              >
                <div className="form-grid">
                  <label className="field">
                    Client-facing
                    service name
                    <input
                      name="displayName"
                      defaultValue={
                        definition.displayName
                      }
                      disabled={
                        readOnly
                      }
                    />
                  </label>

                  <label className="field">
                    Who receives care?
                    <select
                      name="recipientMode"
                      defaultValue={
                        definition.recipientMode
                      }
                      disabled={
                        readOnly
                      }
                    >
                      <option value="NONE">
                        No recipient
                      </option>
                      <option value="SINGLE">
                        One person
                      </option>
                      <option value="MULTIPLE">
                        One or more
                        people
                      </option>
                    </select>
                  </label>

                  <label className="field">
                    Duration
                    <select
                      name="durationMode"
                      defaultValue={
                        definition.durationMode
                      }
                      disabled={
                        readOnly
                      }
                    >
                      <option value="CLIENT_CHOOSES">
                        Client chooses
                      </option>
                      <option value="CALCULATED_FROM_WORKLOAD">
                        Calculated from
                        tasks
                      </option>
                    </select>
                  </label>

                  <label className="field">
                    <span>
                      Recurring care
                    </span>
                    <input
                      name="supportsRecurring"
                      type="checkbox"
                      defaultChecked={
                        definition.supportsRecurring
                      }
                      disabled={
                        readOnly
                      }
                    />
                  </label>

                  <label className="field">
                    <span>
                      Combined Care
                    </span>
                    <input
                      name="supportsCombinedCare"
                      type="checkbox"
                      defaultChecked={
                        definition.supportsCombinedCare
                      }
                      disabled={
                        readOnly
                      }
                    />
                  </label>
                </div>

                <label className="field">
                  Short description
                  <textarea
                    name="shortDescription"
                    rows={2}
                    defaultValue={
                      definition.shortDescription ??
                      ''
                    }
                    disabled={
                      readOnly
                    }
                  />
                </label>

                <label className="field">
                  Client introduction
                  <textarea
                    name="clientIntroText"
                    rows={3}
                    defaultValue={
                      definition.clientIntroText ??
                      ''
                    }
                    disabled={
                      readOnly
                    }
                  />
                </label>

                {!readOnly ? (
                  <button
                    className="primary-button"
                    disabled={
                      !!busy
                    }
                  >
                    Save overview
                  </button>
                ) : null}
              </form>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Categories &
                    activities
                  </h2>
                  <p className="muted">
                    These become the
                    curated choices in
                    the client workspace.
                  </p>
                </div>
              </div>

              <div className="stack">
                {definition.categories.map(
                  (category) => (
                    <details
                      className="panel"
                      style={{
                        boxShadow:
                          'none',
                      }}
                      key={
                        category.id
                      }
                      open
                    >
                      <summary>
                        <strong>
                          {
                            category.displayName
                          }
                        </strong>
                        <span className="muted">
                          {' '}
                          ·{' '}
                          {
                            category.items
                              .length
                          }{' '}
                          item
                          {category
                            .items
                            .length ===
                          1
                            ? ''
                            : 's'}
                        </span>
                      </summary>

                      <div
                        className="stack"
                        style={{
                          marginTop:
                            14,
                        }}
                      >
                        {category.items.map(
                          (item) => (
                            <details
                              className="queue-row"
                              key={
                                item.id
                              }
                            >
                              <summary>
                                <strong>
                                  {
                                    item.displayName
                                  }
                                </strong>
                                <span className="muted">
                                  {' '}
                                  ·{' '}
                                  {
                                    item.recipientScope
                                  }{' '}
                                  ·{' '}
                                  {
                                    item.quantityMode
                                  }
                                </span>
                              </summary>

                              <div
                                style={{
                                  width:
                                    '100%',
                                  marginTop:
                                    12,
                                }}
                              >
                                {item.description ? (
                                  <p className="muted">
                                    {
                                      item.description
                                    }
                                  </p>
                                ) : null}

                                <div className="action-row">
                                  {!readOnly ? (
                                    <button
                                      className="button"
                                      type="button"
                                      disabled={
                                        !!busy
                                      }
                                      onClick={() =>
                                        void removeItem(
                                          item,
                                        )
                                      }
                                    >
                                      Remove item
                                    </button>
                                  ) : null}
                                </div>

                                {item.questions.map(
                                  (
                                    question,
                                  ) => (
                                    <div
                                      className="queue-row"
                                      key={
                                        question.id
                                      }
                                    >
                                      <div>
                                        <strong>
                                          {
                                            question.prompt
                                          }
                                        </strong>
                                        <div className="muted">
                                          {
                                            question.answerType
                                          }
                                          {question.required
                                            ? ' · Required'
                                            : ''}
                                        </div>
                                      </div>
                                    </div>
                                  ),
                                )}

                                {!readOnly ? (
                                  <details>
                                    <summary>
                                      + Add follow-up question
                                    </summary>
                                    <form
                                      onSubmit={(
                                        e,
                                      ) => {
                                        e.preventDefault();
                                        void addQuestion(
                                          item.id,
                                          e.currentTarget,
                                        );
                                      }}
                                    >
                                      <div className="form-grid">
                                        <label className="field">
                                          Code
                                          <input
                                            name="code"
                                            required
                                          />
                                        </label>
                                        <label className="field">
                                          Question
                                          <input
                                            name="prompt"
                                            required
                                          />
                                        </label>
                                        <label className="field">
                                          Answer
                                          <select
                                            name="answerType"
                                            defaultValue="TEXT"
                                          >
                                            <option value="TEXT">
                                              Text
                                            </option>
                                            <option value="INTEGER">
                                              Number
                                            </option>
                                            <option value="BOOLEAN">
                                              Yes /
                                              No
                                            </option>
                                            <option value="SINGLE_CHOICE">
                                              One
                                              choice
                                            </option>
                                            <option value="MULTI_CHOICE">
                                              Multiple
                                              choices
                                            </option>
                                          </select>
                                        </label>
                                        <label className="field">
                                          Help text
                                          <input
                                            name="helpText"
                                          />
                                        </label>
                                        <label className="field">
                                          <span>
                                            Required
                                          </span>
                                          <input
                                            name="required"
                                            type="checkbox"
                                          />
                                        </label>
                                      </div>
                                      <button className="primary-button">
                                        Add question
                                      </button>
                                    </form>
                                  </details>
                                ) : null}
                              </div>
                            </details>
                          ),
                        )}
                      </div>

                      {!readOnly ? (
                        <details
                          style={{
                            marginTop:
                              14,
                          }}
                        >
                          <summary>
                            <strong>
                              + Add activity
                              or task
                            </strong>
                          </summary>

                          <form
                            onSubmit={(
                              e,
                            ) => {
                              e.preventDefault();
                              void addItem(
                                category.id,
                                e.currentTarget,
                              );
                            }}
                          >
                            <div className="form-grid">
                              <label className="field">
                                Client name
                                <input
                                  name="displayName"
                                  required
                                />
                              </label>
                              <label className="field">
                                Internal code
                                <input
                                  name="code"
                                  required
                                />
                              </label>
                              <label className="field">
                                Kind
                                <select
                                  name="itemKind"
                                  defaultValue={
                                    definition.serviceType ===
                                    'HOME_CARE'
                                      ? 'TASK'
                                      : 'ACTIVITY'
                                  }
                                >
                                  <option value="ACTIVITY">
                                    Activity
                                  </option>
                                  <option value="TASK">
                                    Task
                                  </option>
                                  <option value="SUPPORT_NEED">
                                    Support
                                    need
                                  </option>
                                </select>
                              </label>
                              <label className="field">
                                Applies to
                                <select
                                  name="recipientScope"
                                  defaultValue="SHARED"
                                >
                                  <option value="SHARED">
                                    Shared
                                  </option>
                                  <option value="PER_RECIPIENT">
                                    Individual
                                    recipient
                                  </option>
                                  <option value="EITHER">
                                    Shared
                                    or
                                    individual
                                  </option>
                                </select>
                              </label>
                              <label className="field">
                                Quantity
                                <select
                                  name="quantityMode"
                                  defaultValue="NONE"
                                >
                                  <option value="NONE">
                                    No
                                    quantity
                                  </option>
                                  <option value="NUMBER">
                                    Number
                                  </option>
                                  <option value="BAND">
                                    Quantity
                                    band
                                  </option>
                                  <option value="OPTION">
                                    Choice
                                  </option>
                                </select>
                              </label>
                              <label className="field">
                                Minimum
                                quantity
                                <input
                                  name="minimumQuantity"
                                  type="number"
                                  min="0"
                                />
                              </label>
                              <label className="field">
                                Maximum
                                quantity
                                <input
                                  name="maximumQuantity"
                                  type="number"
                                  min="0"
                                />
                              </label>
                              <label className="field">
                                Sort
                                order
                                <input
                                  name="sortOrder"
                                  type="number"
                                  defaultValue="0"
                                />
                              </label>
                              <label className="field">
                                <span>
                                  Allow
                                  custom
                                  add-on
                                </span>
                                <input
                                  name="allowsCustomAddon"
                                  type="checkbox"
                                />
                              </label>
                              <label className="field">
                                <span>
                                  Ask for
                                  notes
                                </span>
                                <input
                                  name="requiresNotes"
                                  type="checkbox"
                                />
                              </label>
                            </div>
                            <label className="field">
                              Description
                              <textarea
                                name="description"
                                rows={2}
                              />
                            </label>
                            <button className="primary-button">
                              Add item
                            </button>
                          </form>
                        </details>
                      ) : null}
                    </details>
                  ),
                )}
              </div>

              {!readOnly ? (
                <details
                  style={{
                    marginTop: 18,
                  }}
                >
                  <summary>
                    <strong>
                      + Add category
                    </strong>
                  </summary>
                  <form
                    onSubmit={(
                      e,
                    ) => {
                      e.preventDefault();
                      void addCategory(
                        e.currentTarget,
                      );
                    }}
                  >
                    <div className="form-grid">
                      <label className="field">
                        Name
                        <input
                          name="displayName"
                          required
                        />
                      </label>
                      <label className="field">
                        Code
                        <input
                          name="code"
                          required
                        />
                      </label>
                      <label className="field">
                        Sort order
                        <input
                          name="sortOrder"
                          type="number"
                          defaultValue="0"
                        />
                      </label>
                    </div>
                    <label className="field">
                      Description
                      <textarea
                        name="description"
                        rows={2}
                      />
                    </label>
                    <button className="primary-button">
                      Add category
                    </button>
                  </form>
                </details>
              ) : null}
            </section>

            {definition.serviceType !==
            'HOME_CARE' ? (
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Recipient profile
                      fields
                    </h2>
                    <p className="muted">
                      Saved once and
                      reused as defaults
                      in future bookings.
                    </p>
                  </div>
                </div>

                <div className="queue-list">
                  {recipientFields.map(
                    (field) => (
                      <div
                        className="queue-row"
                        key={
                          field.id
                        }
                      >
                        <div>
                          <strong>
                            {
                              field.label
                            }
                          </strong>
                          <div className="muted">
                            {
                              field.answerType
                            }
                            {field.required
                              ? ' · Required'
                              : ''}
                          </div>
                        </div>
                      </div>
                    ),
                  )}
                </div>

                {!readOnly ? (
                  <details
                    style={{
                      marginTop: 16,
                    }}
                  >
                    <summary>
                      <strong>
                        + Add profile
                        field
                      </strong>
                    </summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void addRecipientField(
                          e.currentTarget,
                        );
                      }}
                    >
                      <div className="form-grid">
                        <label className="field">
                          Label
                          <input
                            name="label"
                            required
                          />
                        </label>
                        <label className="field">
                          Code
                          <input
                            name="code"
                            required
                          />
                        </label>
                        <label className="field">
                          Answer type
                          <select
                            name="answerType"
                            defaultValue="TEXT"
                          >
                            <option value="TEXT">
                              Text
                            </option>
                            <option value="INTEGER">
                              Number
                            </option>
                            <option value="BOOLEAN">
                              Yes / No
                            </option>
                            <option value="SINGLE_CHOICE">
                              One choice
                            </option>
                            <option value="MULTI_CHOICE">
                              Multiple
                              choices
                            </option>
                          </select>
                        </label>
                        <label className="field">
                          Help text
                          <input name="helpText" />
                        </label>
                        <label className="field">
                          <span>
                            Required
                          </span>
                          <input
                            name="required"
                            type="checkbox"
                          />
                        </label>
                      </div>
                      <button className="primary-button">
                        Save profile
                        field
                      </button>
                    </form>
                  </details>
                ) : null}
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </StaffShell>
  );
}
