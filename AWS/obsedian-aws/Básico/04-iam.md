# 4. IAM

O IAM controla quem pode fazer o quê na AWS. O usuário, ou a role de um serviço, faz um pedido; a policy diz se aquela ação é permitida naquele recurso. O ARN é o identificador de cada um deles. Numa empresa, o sistema de notas pode listar o bucket de documentos e o de backups permanece fora do alcance dessa policy.

O Floci aceita a chave `test` e não reproduz todas as negativas de permissão da AWS. O objetivo é ler usuário, policy e ARN.

Pré-requisito: [[inicio|preparação]] feita neste terminal. O bucket `estudos-bucket` pode já ter sido apagado; a policy cita o nome mesmo assim.

## Checklist

- [ ] Criar o usuário
- [ ] Ler o ARN do usuário
- [ ] Criar a policy
- [ ] Ler o ARN da policy
- [ ] Anexar a policy ao usuário
- [ ] Listar as policies do usuário
- [ ] Criar a role `lambda`
- [ ] Ler o ARN da role
- [ ] Anexar a policy à role
- [ ] Listar as policies da role

## Comandos

```bash
aws iam create-user --user-name estudo
aws iam get-user --user-name estudo
```

O campo `Arn` de `get-user` tem a forma `arn:aws:iam::000000000000:user/estudo`.

```bash
aws iam create-policy \
  --policy-name EstudoListarBucket \
  --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::estudos-bucket"}]}'

aws iam attach-user-policy \
  --user-name estudo \
  --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket

aws iam list-attached-user-policies --user-name estudo
```

`Action` é o que a policy permite. `Resource` é sobre qual bucket. `Allow` libera essa combinação.

A Lambda não usa o usuário `estudo`. Ela assume uma role. O documento de confiança diz que o serviço `lambda.amazonaws.com` pode fazer `sts:AssumeRole`.

```bash
aws iam create-role \
  --role-name lambda \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'

aws iam get-role --role-name lambda

aws iam attach-role-policy \
  --role-name lambda \
  --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket

aws iam list-attached-role-policies --role-name lambda
```

O campo `Arn` de `get-role` tem a forma `arn:aws:iam::000000000000:role/lambda`. É esse ARN que o `create-function` da Lambda recebe em `--role`.

## Referência

Estes são os comandos de uso diário do `aws iam` para usuário, policy e role. MFA, SAML e provedor de identidade ficam de fora.

### aws iam create-user

Cria um usuário.

```bash
aws iam create-user --user-name estudo
```

### aws iam get-user

Mostra o usuário e o ARN.

```bash
aws iam get-user --user-name estudo
```

### aws iam list-users

Lista os usuários.

```bash
aws iam list-users
```

### aws iam delete-user

Apaga o usuário. As policies anexadas precisam ser removidas antes.

```bash
aws iam delete-user --user-name estudo
```

### aws iam create-policy

Cria uma policy e devolve o ARN dela.

```bash
aws iam create-policy \
  --policy-name EstudoListarBucket \
  --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::estudos-bucket"}]}'
```

### aws iam list-policies

Lista as policies criadas aqui. `--scope Local` esconde as policies gerenciadas pela AWS.

```bash
aws iam list-policies --scope Local
```

### aws iam delete-policy

Apaga uma policy. Ela não pode estar anexada.

```bash
aws iam delete-policy --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket
```

### aws iam attach-user-policy

Anexa uma policy a um usuário.

```bash
aws iam attach-user-policy \
  --user-name estudo \
  --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket
```

### aws iam detach-user-policy

Remove a policy do usuário. A policy continua existindo.

```bash
aws iam detach-user-policy \
  --user-name estudo \
  --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket
```

### aws iam list-attached-user-policies

Lista as policies anexadas ao usuário.

```bash
aws iam list-attached-user-policies --user-name estudo
```

### aws iam create-role

Cria uma role. O documento diz qual serviço pode assumi-la. A Lambda usa uma role, não um usuário.

```bash
aws iam create-role \
  --role-name lambda \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
```

### aws iam get-role

Mostra a role e o ARN.

```bash
aws iam get-role --role-name lambda
```

### aws iam attach-role-policy

Anexa uma policy a uma role.

```bash
aws iam attach-role-policy \
  --role-name lambda \
  --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket
```

### aws iam list-attached-role-policies

Lista as policies anexadas à role.

```bash
aws iam list-attached-role-policies --role-name lambda
```

### aws iam list-roles

Lista as roles.

```bash
aws iam list-roles
```

### aws iam detach-role-policy

Remove a policy da role. A policy continua existindo.

```bash
aws iam detach-role-policy \
  --role-name lambda \
  --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket
```

### aws iam delete-role

Apaga a role. As policies anexadas precisam ser removidas antes.

```bash
aws iam delete-role --role-name lambda
```
