import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ConsumptionDto,
  CreateTopicDto,
  DeletedDto,
  PublishDto,
  PublishedDto,
  SubscribeDto,
  SubscribedDto,
  TopicCreatedDto,
  TopicDetailDto,
  TopicListDto,
  UnsubscribeDto,
} from "./sns.dto";
import { SnsService } from "./sns.service";

@ApiTags("sns")
@Controller("sns")
export class SnsController {
  constructor(private readonly sns: SnsService) {}

  @Get("topics")
  @ApiOperation({ summary: "Lista os tópicos. Equivale a aws sns list-topics." })
  @ApiOkResponse({ type: TopicListDto })
  async listTopics(): Promise<TopicListDto> {
    return { topics: await this.sns.listTopics() };
  }

  @Post("topics")
  @HttpCode(201)
  @ApiOperation({ summary: "Cria o tópico. Equivale a aws sns create-topic." })
  @ApiOkResponse({ type: TopicCreatedDto })
  createTopic(@Body() body: CreateTopicDto): Promise<TopicCreatedDto> {
    return this.sns.createTopic(body?.name ?? "");
  }

  @Get("topics/:name")
  @ApiOperation({
    summary: "Mostra o ARN e as inscrições. Equivale a aws sns get-topic-attributes e aws sns list-subscriptions-by-topic.",
  })
  @ApiOkResponse({ type: TopicDetailDto })
  getTopic(@Param("name") name: string): Promise<TopicDetailDto> {
    return this.sns.getTopic(name);
  }

  @Delete("topics/:name")
  @ApiOperation({ summary: "Apaga o tópico e as inscrições dele. Equivale a aws sns delete-topic." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteTopic(@Param("name") name: string): Promise<DeletedDto> {
    await this.sns.deleteTopic(name);
    return { deleted: true };
  }

  @Post("topics/:name/subscriptions")
  @HttpCode(201)
  @ApiOperation({
    summary:
      "Inscreve a Lambda ou a fila. Na Lambda, cria consumir-sns se precisar e autoriza o tópico. Na fila, grava a policy de envio. Equivale a aws sns subscribe.",
  })
  @ApiOkResponse({ type: SubscribedDto })
  subscribe(@Param("name") name: string, @Body() body: SubscribeDto): Promise<SubscribedDto> {
    return this.sns.subscribe(name, body?.protocol ?? "", body?.endpoint ?? "");
  }

  @Delete("topics/:name/subscriptions")
  @ApiOperation({ summary: "Remove a inscrição. Equivale a aws sns unsubscribe." })
  @ApiOkResponse({ type: DeletedDto })
  async unsubscribe(@Param("name") name: string, @Body() body: UnsubscribeDto): Promise<DeletedDto> {
    await this.sns.unsubscribe(name, body?.subscriptionArn ?? "");
    return { deleted: true };
  }

  @Post("topics/:name/messages")
  @ApiOperation({ summary: "Publica o texto. Cada inscrição recebe uma cópia. Equivale a aws sns publish." })
  @ApiOkResponse({ type: PublishedDto })
  publish(@Param("name") name: string, @Body() body: PublishDto): Promise<PublishedDto> {
    return this.sns.publish(name, body?.message ?? "");
  }

  @Get("topics/:name/consumo")
  @ApiOperation({
    summary: "Lê no log da função consumir-sns o aviso que o tópico entregou. Equivale a aws logs filter-log-events.",
  })
  @ApiOkResponse({ type: ConsumptionDto })
  consumption(@Param("name") name: string): Promise<ConsumptionDto> {
    return this.sns.consumption(name);
  }
}
