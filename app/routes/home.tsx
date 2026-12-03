import { useChat } from '@ai-sdk/react';
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai';
import * as React from 'react';

import { ChatMessage } from '~/components/chat-message';
import { PromptForm } from '~/components/prompt-form';
import { QuestionCard } from '~/components/question-card';
import { StatusIcon } from '~/components/status-icon';
import { Suggestions } from '~/components/suggestions';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '~/components/ui/empty';
import { Message, MessageContent } from '~/components/ui/message';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport
} from '~/components/ui/message-scroller';
import { Trace, TraceIcon, TraceLine, TraceTitle } from '~/components/ui/trace';

import { appContext } from '~/context';
import { getAvailableModels } from '~/lib/models.server';
import type { ChatUIMessage } from '~/tools';

import type { Route } from './+types/home';

export function meta(): Route.MetaDescriptors {
  return [
    { title: 'Chat' },
    {
      name: 'description',
      content: 'A chatbot template built using React Router, shadcn/ui, shadcn/react and shadcn/typeset, powered by the AI SDK and OpenAI.'
    }
  ];
}

// Models are decided on the server: real OpenAI models when an API key is
// configured, otherwise the built-in mock model.
export function loader({ context }: Route.LoaderArgs) {
  const { env } = context.get(appContext);
  return { models: getAvailableModels(env) };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { models } = loaderData;

  // --- Page state -----------------------------------------------------------

  const [model, setModel] = React.useState(models[0]?.id ?? '');

  const { messages, sendMessage, regenerate, status, stop, error, addToolOutput } = useChat<ChatUIMessage>({
    // Resume the conversation automatically once the user has answered the
    // ask_user questionnaire.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls
  });

  const resolvedModel = models.some((m) => m.id === model) ? model : (models[0]?.id ?? '');

  const isBusy = status === 'submitted' || status === 'streaming';

  const lastMessage = messages.at(-1);
  const pendingQuestion =
    lastMessage?.role === 'assistant'
      ? lastMessage.parts.find(
          (part): part is Extract<typeof part, { type: 'tool-ask_user' }> =>
            part.type === 'tool-ask_user' && (part.state === 'input-streaming' || part.state === 'input-available')
        )
      : undefined;

  function send(text: string) {
    void sendMessage({ text }, { body: { model: resolvedModel } });
  }

  // --- Page ---------------------------------------------------------------

  return (
    <div className="mx-auto flex min-h-0 w-full flex-1 flex-col">
      {messages.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <Empty>
            <EmptyHeader>
              <EmptyTitle>What can I help with?</EmptyTitle>
              <EmptyDescription>Pick a model and start chatting. Responses stream in as the model generates them.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Suggestions onSelect={send} />
            </EmptyContent>
          </Empty>
        </div>
      ) : (
        <MessageScrollerProvider autoScroll>
          <MessageScroller className="flex-1">
            <MessageScrollerViewport>
              <MessageScrollerContent className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-6">
                {messages.map((message) => (
                  <MessageScrollerItem key={message.id} messageId={message.id} scrollAnchor={message.role === 'user'}>
                    <ChatMessage
                      message={message}
                      isStreaming={isBusy && message.id === lastMessage?.id}
                      onRetry={
                        !isBusy && message.id === lastMessage?.id
                          ? () =>
                              void regenerate({
                                messageId: message.id,
                                body: { model: resolvedModel }
                              })
                          : undefined
                      }
                    />
                  </MessageScrollerItem>
                ))}
                {status === 'submitted' && (
                  <MessageScrollerItem messageId="thinking">
                    <Message>
                      <MessageContent>
                        <Trace>
                          <TraceLine status="running">
                            <TraceIcon>
                              <StatusIcon status="running" />
                            </TraceIcon>
                            <TraceTitle>Thinking</TraceTitle>
                          </TraceLine>
                        </Trace>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                )}
              </MessageScrollerContent>
              {pendingQuestion && (
                <QuestionCard
                  part={pendingQuestion}
                  onAnswer={(toolCallId, answer) => {
                    void addToolOutput({
                      tool: 'ask_user',
                      toolCallId,
                      output: answer,
                      options: { body: { model: resolvedModel } }
                    });
                  }}
                />
              )}
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      )}

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-6 pb-6">
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Request failed</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
        <PromptForm
          models={models}
          model={resolvedModel}
          onModelChange={setModel}
          isBusy={isBusy}
          onSubmit={send}
          onStop={() => void stop()}
        />
      </div>
    </div>
  );
}
