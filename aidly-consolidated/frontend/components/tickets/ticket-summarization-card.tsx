'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sparkles,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle,
  Clock,
  AlertTriangle,
  Lightbulb,
  ListChecks,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface TicketSummarizationCardProps {
  ticketId: string;
  ticketSubject: string;
  ticketDescription: string;
  ticketComments?: Array<{
    content: string;
    is_internal_note?: boolean;
    user?: { name: string };
    client?: { name: string };
  }>;
  className?: string;
}

interface SummarizationData {
  summary: string;
  key_points: string[];
  action_items: string[];
  customer_sentiment: 'positive' | 'neutral' | 'negative' | 'frustrated';
  urgency_indicator: 'low' | 'medium' | 'high' | 'critical';
  suggested_category?: string;
  provider?: string;
  source?: string;
}

const sentimentConfig = {
  positive: {
    label: 'Positive',
    color: 'bg-green-100 text-green-800 border-green-200',
    icon: CheckCircle,
  },
  neutral: {
    label: 'Neutral',
    color: 'bg-gray-100 text-gray-800 border-gray-200',
    icon: MessageSquare,
  },
  negative: {
    label: 'Negative',
    color: 'bg-orange-100 text-orange-800 border-orange-200',
    icon: AlertTriangle,
  },
  frustrated: {
    label: 'Frustrated',
    color: 'bg-red-100 text-red-800 border-red-200',
    icon: AlertCircle,
  },
};

const urgencyConfig = {
  low: {
    label: 'Low',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: Clock,
  },
  medium: {
    label: 'Medium',
    color: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    icon: Clock,
  },
  high: {
    label: 'High',
    color: 'bg-orange-100 text-orange-800 border-orange-200',
    icon: AlertTriangle,
  },
  critical: {
    label: 'Critical',
    color: 'bg-red-100 text-red-800 border-red-200',
    icon: AlertCircle,
  },
};

export function TicketSummarizationCard({
  ticketId,
  ticketSubject,
  ticketDescription,
  ticketComments = [],
  className,
}: TicketSummarizationCardProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Build the full text content for summarization
  const buildTextContent = () => {
    let content = `Subject: ${ticketSubject}\n\n`;
    content += `Description: ${ticketDescription}\n\n`;

    if (ticketComments.length > 0) {
      content += 'Conversation:\n';
      ticketComments
        .filter((c) => !c.is_internal_note)
        .forEach((comment, idx) => {
          const sender = comment.user?.name || comment.client?.name || 'Unknown';
          content += `[${sender}]: ${comment.content}\n`;
        });
    }

    return content;
  };

  const {
    data: summarizationData,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['ticket-summarization', ticketId],
    queryFn: async () => {
      const textContent = buildTextContent();
      const response = await api.ai.summarizeTicket({
        text: textContent,
        subject: ticketSubject,
        ticket_id: ticketId,
        include_key_points: true,
        include_action_items: true,
        include_sentiment: true,
      });
      return response.data.data as SummarizationData;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  const sentiment = summarizationData?.customer_sentiment || 'neutral';
  const urgency = summarizationData?.urgency_indicator || 'medium';
  const SentimentIcon = sentimentConfig[sentiment]?.icon || MessageSquare;
  const UrgencyIcon = urgencyConfig[urgency]?.icon || Clock;

  if (error) {
    return (
      <Card className={cn('border-red-200 bg-red-50', className)}>
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-red-800">
              <AlertCircle className="h-4 w-4" />
              AI Summary Unavailable
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefresh}
              className="h-7 px-2 text-red-700 hover:text-red-800 hover:bg-red-100"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <p className="text-xs text-red-700">
            Unable to generate AI summary. The AI service may be unavailable or not configured.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn('border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50', className)}>
      <CardHeader className="p-4 pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-purple-900">
            <Sparkles className="h-4 w-4 text-purple-600" />
            AI Context Summary
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefresh}
              disabled={isFetching || isRefreshing}
              className="h-7 px-2 text-purple-700 hover:text-purple-800 hover:bg-purple-100"
            >
              <RefreshCw className={cn('h-3 w-3', (isFetching || isRefreshing) && 'animate-spin')} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
              className="h-7 px-2 text-purple-700 hover:text-purple-800 hover:bg-purple-100"
            >
              {isExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="p-4 pt-2 space-y-3">
          {isLoading || isFetching ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-6 w-6 animate-spin text-purple-600" />
              <span className="ml-2 text-sm text-purple-700">Generating summary...</span>
            </div>
          ) : (
            <>
              {/* Summary */}
              <div className="space-y-1">
                <p className="text-sm text-gray-700 leading-relaxed">
                  {summarizationData?.summary || 'No summary available.'}
                </p>
              </div>

              {/* Indicators Row */}
              <div className="flex flex-wrap gap-2">
                <Badge
                  variant="outline"
                  className={cn('text-xs flex items-center gap-1', sentimentConfig[sentiment]?.color)}
                >
                  <SentimentIcon className="h-3 w-3" />
                  {sentimentConfig[sentiment]?.label}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn('text-xs flex items-center gap-1', urgencyConfig[urgency]?.color)}
                >
                  <UrgencyIcon className="h-3 w-3" />
                  {urgencyConfig[urgency]?.label} Urgency
                </Badge>
                {summarizationData?.suggested_category && (
                  <Badge variant="outline" className="text-xs bg-purple-100 text-purple-800 border-purple-200">
                    {summarizationData.suggested_category}
                  </Badge>
                )}
              </div>

              {/* Key Points */}
              {summarizationData?.key_points && summarizationData.key_points.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-purple-800">
                    <Lightbulb className="h-3 w-3" />
                    Key Points
                  </div>
                  <ul className="space-y-1 pl-4">
                    {summarizationData.key_points.map((point, idx) => (
                      <li key={idx} className="text-xs text-gray-600 list-disc">
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Action Items */}
              {summarizationData?.action_items && summarizationData.action_items.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-purple-800">
                    <ListChecks className="h-3 w-3" />
                    Suggested Actions
                  </div>
                  <ul className="space-y-1 pl-4">
                    {summarizationData.action_items.map((item, idx) => (
                      <li key={idx} className="text-xs text-gray-600 list-disc">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Provider Badge */}
              {summarizationData?.provider && summarizationData.source !== 'fallback' && (
                <div className="pt-1 flex justify-end">
                  <span className="text-[10px] text-purple-400 flex items-center gap-1">
                    <Sparkles className="h-2.5 w-2.5" />
                    Powered by {summarizationData.provider === 'gemini' ? 'Gemini AI' : summarizationData.provider}
                  </span>
                </div>
              )}
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}
