import { Store, Search, Star, Download, Bot } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import type { DomainId } from "@/lib/types";

interface MarketplaceAgent {
  id: string;
  name: string;
  description: string;
  domain: DomainId;
  author: string;
  rating: number;
  installs: number;
  tags: string[];
}

/** Placeholder marketplace data */
const mockAgents: MarketplaceAgent[] = [
  {
    id: "mp-1",
    name: "Rent Reminder Pro",
    description: "Automated rent collection reminders via WhatsApp with M-Pesa STK push integration.",
    domain: "real-estate",
    author: "Kynes Labs",
    rating: 4.8,
    installs: 342,
    tags: ["payments", "reminders", "m-pesa"],
  },
  {
    id: "mp-2",
    name: "Booking Assistant",
    description: "Guest booking management with calendar sync and automated confirmation messages.",
    domain: "hospitality",
    author: "Kynes Labs",
    rating: 4.6,
    installs: 189,
    tags: ["booking", "calendar", "automation"],
  },
  {
    id: "mp-3",
    name: "Appointment Scheduler",
    description: "Patient appointment scheduling with SMS reminders and follow-up protocols.",
    domain: "healthcare",
    author: "Community",
    rating: 4.3,
    installs: 95,
    tags: ["appointments", "sms", "health"],
  },
  {
    id: "mp-4",
    name: "Loan Calculator Bot",
    description: "Interactive loan calculator with amortization schedules and repayment tracking.",
    domain: "finance",
    author: "Community",
    rating: 4.5,
    installs: 156,
    tags: ["finance", "loans", "calculations"],
  },
];

/**
 * Marketplace page — browse and install community/Kynes sub-agents.
 * Implements P5 (Capability Discovery): users discover new agent capabilities.
 */
export default function Marketplace() {
  const [search, setSearch] = useState("");

  const filtered = mockAgents.filter(
    (a) =>
      !search ||
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase()) ||
      a.tags.some((t) => t.includes(search.toLowerCase())),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Marketplace</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Discover and install pre-built sub-agents for your domain
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search agents..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Agent grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((agent) => (
          <Card key={agent.id} className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-primary/10">
                  <Bot className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-base">{agent.name}</CardTitle>
                  <CardDescription className="text-xs">
                    by {agent.author}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {agent.description}
              </p>

              {/* Tags */}
              <div className="flex flex-wrap gap-1">
                {agent.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-[10px]">
                    {tag}
                  </Badge>
                ))}
              </div>

              {/* Stats */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Star className="h-3 w-3 fill-warning text-warning" />
                  {agent.rating}
                </span>
                <span className="flex items-center gap-1">
                  <Download className="h-3 w-3" />
                  {agent.installs} installs
                </span>
                <Badge variant="outline" className="text-[10px] capitalize">
                  {agent.domain.replace("-", " ")}
                </Badge>
              </div>
            </CardContent>
            <CardFooter>
              <Button className="w-full" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Install Agent
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
